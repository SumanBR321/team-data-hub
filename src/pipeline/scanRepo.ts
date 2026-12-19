import { asSystem, type Tx } from "@/lib/db";
import { log } from "@/lib/log";
import { ProviderError } from "./collect/http";
import { readEpss, readKev } from "./process/enrich";
import { buildFindings, type FindingCandidate } from "./process/findings";
import { LockfileError, parseLockfile, type Dependency } from "./process/lockfile";
import { normaliseVuln, readBatchAnswers, type NormalisedVuln } from "./process/osv";
import { planReconcile, type ReconcilePlan } from "./process/reconcile";
import { liveSource, type Source } from "./source";

// Step 3.8 — the orchestrator: one scan of one repo, stages 0–9 of architecture.md §1.3.
// Rules it guarantees: raw first (via the Source), a failed scan changes no finding (D-24),
// idempotent (same commit → same findings), every change written to activity_log (D-26).

export type Trigger = "daily" | "manual" | "fix_pushed";
export type ScanResult =
  | { status: "succeeded"; scanRunId: number; commitSha: string; findings: number; plan: ReconcilePlan; timingsMs: Record<string, number> }
  | { status: "failed"; scanRunId: number; error: string; timingsMs: Record<string, number> };

export class RateLimited extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super(`This repo was scanned less than a minute ago — try again in ${retryAfterSeconds} s`);
    this.name = "RateLimited";
  }
}

type RepoRow = { id: number; owner: string; name: string; team_id: number; org_id: number };

const RATE_LIMIT_SECONDS = 60; // D-17: at most one on-demand scan per repo per minute

// Stage 0: check the rate limit and record the scan as "running" — in one transaction, with the repo row
// locked, so two clicks at the same moment can't both start a scan.
async function startScan(repoId: number, trigger: Trigger, triggeredBy: number | null) {
  return asSystem(`scan start (${trigger})`, async (tx) => {
    const repo = (await tx.query(
      `SELECT r.id, r.owner, r.name, r.team_id, t.org_id FROM repos r JOIN teams t ON t.id = r.team_id WHERE r.id = $1 FOR UPDATE OF r`,
      [repoId],
    )).rows[0] as RepoRow | undefined;
    if (!repo) throw new Error(`repo ${repoId} not found`);
    if (trigger !== "daily") {
      const last = await tx.query(
        `SELECT EXTRACT(EPOCH FROM now() - started_at)::int AS age FROM scan_runs
         WHERE repo_id = $1 AND trigger <> 'daily' ORDER BY started_at DESC LIMIT 1`,
        [repoId],
      );
      const age = last.rows[0]?.age;
      if (age !== undefined && age < RATE_LIMIT_SECONDS) return { repo, scanRunId: 0, limitedFor: RATE_LIMIT_SECONDS - age };
    }
    const run = await tx.query(
      "INSERT INTO scan_runs (repo_id, trigger, triggered_by, status) VALUES ($1, $2, $3, 'running') RETURNING id",
      [repoId, trigger, triggeredBy],
    );
    const scanRunId: number = run.rows[0].id;
    await activity(tx, triggeredBy, "scan.started", "scan_run", scanRunId, repo, { trigger });
    return { repo, scanRunId, limitedFor: 0 };
  });
}

async function activity(tx: Tx, actorId: number | null, action: string, entityType: string, entityId: number, repo: RepoRow, details: object) {
  await tx.query(
    "INSERT INTO activity_log (actor_id, action, entity_type, entity_id, org_id, team_id, details) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    [actorId, action, entityType, String(entityId), repo.org_id, repo.team_id, JSON.stringify(details)],
  );
}

export async function scanRepo(
  repoId: number,
  trigger: Trigger,
  triggeredBy: number | null = null,
  makeSource: (scanRunId: number) => Source = liveSource,
): Promise<ScanResult> {
  const { repo, scanRunId, limitedFor } = await startScan(repoId, trigger, triggeredBy);
  if (limitedFor > 0) {
    // Logged in its own transaction (the check above has already finished), then refused → HTTP 429.
    await asSystem("scan rate limited", (tx) => activity(tx, triggeredBy, "scan.rate_limited", "repo", repoId, repo, { trigger }));
    throw new RateLimited(limitedFor);
  }
  const source = makeSource(scanRunId);
  const timings: Record<string, number> = {};
  const timed = async <T>(stage: string, fn: () => Promise<T>): Promise<T> => {
    const t = Date.now();
    try {
      return await fn();
    } finally {
      timings[stage] = Date.now() - t;
    }
  };
  const ref = { owner: repo.owner, name: repo.name };
  log.info({ scan_run_id: scanRunId, repo: `${repo.owner}/${repo.name}`, trigger }, "scan.started");

  try {
    // 1. COLLECT GitHub: latest commit on the default branch (D-38), then its lockfile
    const commit = await timed("github", async () => {
      const c = await source.commit(ref);
      if (c.httpStatus === 404) throw new ScanError("Repo not found or not public");
      if (c.httpStatus !== 200) throw new ScanError(`GitHub answered ${c.httpStatus}`);
      const sha = c.text.trim();
      const lock = await source.lockfile(ref, sha);
      if (lock.httpStatus === 404) throw new ScanError("No package-lock.json on the default branch (no findings ≠ safe)");
      if (lock.httpStatus !== 200) throw new ScanError(`GitHub answered ${lock.httpStatus} for the lockfile`);
      return { sha, lockText: lock.text };
    });

    // 2. PARSE
    const deps = parseLockfile(commit.lockText);

    // 3–4. COLLECT OSV: which versions have flaws, then the details of each flaw
    const idsByPackage = await timed("osv_batch", async () =>
      readBatchAnswers(deps, (await source.osvBatch(deps)).map((r) => okJson(r.httpStatus, r.text, "OSV"))),
    );
    const latestChange = new Map<string, string>(); // flaw id → newest "modified" time OSV reported for it
    for (const v of [...idsByPackage.values()].flat()) if (!latestChange.has(v.id) || v.modified > latestChange.get(v.id)!) latestChange.set(v.id, v.modified);
    const vulns = await timed("osv_details", () => fetchDetails(source, latestChange));

    // 6. ENRICH with KEV + EPSS
    const kev = await timed("kev", async () => {
      const answer = await source.kev();
      return readKev(okJson(answer.httpStatus, answer.text, "KEV"));
    });
    const epss = await timed("epss", async () =>
      readEpss((await source.epss([...vulns.values()].flatMap((v) => (v.cveId ? [v.cveId] : [])))).map((r) => okJson(r.httpStatus, r.text, "EPSS"))),
    );

    // 7. BUILD FINDINGS
    const vulnsByPackage = new Map([...idsByPackage].map(([k, list]) => [k, list.map((v) => vulns.get(v.id)).filter((v): v is NormalisedVuln => !!v)]));
    const candidates = buildFindings(deps, vulnsByPackage, kev, epss);

    // 8–9. RECONCILE + finish — one transaction: either everything is written or nothing is
    const plan = await timed("db", () =>
      asSystem(`scan write ${scanRunId}`, async (tx) => {
        await upsertVulnerabilities(tx, [...vulns.values()], kev, epss);
        await replaceDependencies(tx, repo.id, deps, scanRunId);
        const open = (await tx.query("SELECT id, package, version FROM findings WHERE repo_id = $1 AND status = 'open'", [repo.id])).rows;
        const plan = planReconcile(open, candidates, deps);
        await applyPlan(tx, repo, plan, scanRunId, commit.sha, triggeredBy);
        return plan;
      }),
    );
    await asSystem("scan finish", async (tx) => {
      await tx.query("UPDATE scan_runs SET status = 'succeeded', commit_sha = $2, finished_at = now(), timings_ms = $3 WHERE id = $1", [
        scanRunId, commit.sha, JSON.stringify(timings),
      ]);
      await activity(tx, triggeredBy, "scan.succeeded", "scan_run", scanRunId, repo, {
        commit_sha: commit.sha, findings: candidates.length, opened: plan.open.length, closed: plan.close.length,
      });
    });
    log.info({ scan_run_id: scanRunId, commit_sha: commit.sha, findings: candidates.length, timings_ms: timings }, "scan.succeeded");
    return { status: "succeeded", scanRunId, commitSha: commit.sha, findings: candidates.length, plan, timingsMs: timings };
  } catch (err) {
    // A failed scan records why and changes NO finding (D-24). Unexpected errors are reported the same way.
    const error = err instanceof ScanError || err instanceof LockfileError || err instanceof ProviderError ? err.message : `unexpected error: ${(err as Error).message}`;
    await asSystem("scan failed", async (tx) => {
      await tx.query("UPDATE scan_runs SET status = 'failed', error = $2, finished_at = now(), timings_ms = $3 WHERE id = $1", [scanRunId, error, JSON.stringify(timings)]);
      await activity(tx, triggeredBy, "scan.failed", "scan_run", scanRunId, repo, { error });
    });
    log.error({ scan_run_id: scanRunId, error }, "scan.failed");
    return { status: "failed", scanRunId, error, timingsMs: timings };
  }
}

class ScanError extends Error {}

function okJson(status: number, text: string, provider: string): unknown {
  if (status !== 200) throw new ScanError(`${provider} answered ${status}`);
  return JSON.parse(text);
}

// OSV details, 10 at a time (polite to the provider). The Source may answer from its cache (B-02).
async function fetchDetails(source: Source, latestChange: Map<string, string>): Promise<Map<string, NormalisedVuln>> {
  const ids = [...latestChange.keys()];
  const out = new Map<string, NormalisedVuln>();
  for (let i = 0; i < ids.length; i += 10) {
    const answers = await Promise.all(ids.slice(i, i + 10).map((id) => source.vuln(id, latestChange.get(id))));
    for (const a of answers) {
      const v = normaliseVuln(okJson(a.httpStatus, a.text, "OSV"));
      out.set(v.id, v);
    }
  }
  return out;
}

async function upsertVulnerabilities(tx: Tx, vulns: NormalisedVuln[], kev: Map<string, string>, epss: Map<string, { epss: number; percentile: number; date: string }>) {
  for (const v of vulns) {
    const e = v.cveId ? epss.get(v.cveId) : undefined;
    const kevDate = v.cveId ? kev.get(v.cveId) ?? null : null;
    await tx.query(
      `INSERT INTO vulnerabilities (id, cve_id, summary, severity, severity_rank, in_kev, kev_date_added, epss, epss_percentile, epss_date, osv_modified)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET cve_id = EXCLUDED.cve_id, summary = EXCLUDED.summary, severity = EXCLUDED.severity,
         severity_rank = EXCLUDED.severity_rank, in_kev = EXCLUDED.in_kev, kev_date_added = EXCLUDED.kev_date_added,
         epss = EXCLUDED.epss, epss_percentile = EXCLUDED.epss_percentile, epss_date = EXCLUDED.epss_date,
         osv_modified = EXCLUDED.osv_modified, updated_at = now()`,
      [v.id, v.cveId, v.summary, v.severity, v.severityRank, kevDate !== null, kevDate, e?.epss ?? null, e?.percentile ?? null, e?.date ?? null, v.modified],
    );
  }
}

// The repo's dependency list is replaced by what this commit's lockfile says (one statement, ~1,000 rows).
async function replaceDependencies(tx: Tx, repoId: number, deps: Dependency[], scanRunId: number) {
  await tx.query("DELETE FROM dependencies WHERE repo_id = $1", [repoId]);
  await tx.query(
    `INSERT INTO dependencies (repo_id, name, version, is_dev, scan_run_id)
     SELECT $1, n, v, d, $5 FROM unnest($2::text[], $3::text[], $4::bool[]) AS t(n, v, d)`,
    [repoId, deps.map((d) => d.name), deps.map((d) => d.version), deps.map((d) => d.isDev), scanRunId],
  );
}

async function linkFlaws(tx: Tx, findingId: number, c: FindingCandidate) {
  await tx.query("DELETE FROM finding_vulnerabilities WHERE finding_id = $1", [findingId]);
  for (const f of c.flaws) {
    await tx.query("INSERT INTO finding_vulnerabilities (finding_id, vulnerability_id, fixed_version) VALUES ($1, $2, $3)", [findingId, f.id, f.fixedVersion]);
  }
}

async function applyPlan(tx: Tx, repo: RepoRow, plan: ReconcilePlan, scanRunId: number, sha: string, actorId: number | null) {
  for (const c of plan.open) {
    const id = (await tx.query(
      `INSERT INTO findings (repo_id, package, version, is_dev, status, in_kev, max_epss, max_severity_rank, flaw_count, rank_reason, fix_hint, opened_by_scan_id)
       VALUES ($1,$2,$3,$4,'open',$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [repo.id, c.package, c.version, c.isDev, c.inKev, c.maxEpss, c.maxSeverityRank, c.flawCount, c.rankReason, c.fixHint, scanRunId],
    )).rows[0].id;
    await linkFlaws(tx, id, c);
    await activity(tx, actorId, "finding.opened", "finding", id, repo, { package: c.package, version: c.version, rank_reason: c.rankReason });
  }
  for (const { id, candidate: c } of plan.update) {
    await tx.query(
      `UPDATE findings SET is_dev = $2, in_kev = $3, max_epss = $4, max_severity_rank = $5, flaw_count = $6, rank_reason = $7, fix_hint = $8 WHERE id = $1`,
      [id, c.isDev, c.inKev, c.maxEpss, c.maxSeverityRank, c.flawCount, c.rankReason, c.fixHint],
    );
    await linkFlaws(tx, id, c);
  }
  for (const { id, reason } of plan.close) {
    await tx.query(
      `UPDATE findings SET status = 'closed', closed_at = now(), closed_by_scan_id = $2, close_reason = $3, evidence_commit_sha = $4 WHERE id = $1`,
      [id, scanRunId, reason, sha],
    );
    const still = plan.stillVulnerable.find((s) => s.closedId === id);
    await activity(tx, actorId, "finding.closed", "finding", id, repo, {
      reason, evidence_commit_sha: sha, ...(still ? { still_vulnerable: { new_version: still.newVersion, fix_hint: still.fixHint } } : {}),
    });
  }
}
