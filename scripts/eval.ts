// Evaluation runner (S-06, architecture.md §2.11): runs the REAL pipeline, services and sign-in rules
// on the pinned snapshot (tests/fixtures/eval/snapshot.json) against the real database, and writes
// docs/eval-results.md with Expected (written beforehand, from independent sources) vs Actual (measured here).
// Run: npm run eval          (offline, repeatable — also run in CI, never blocking)
//      npm run eval -- --live (also measures drift against today's live OSV data, case W5)
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { asSystem } from "@/lib/db";
import type { AppUser } from "@/lib/identity";
import type { RawResponse } from "@/pipeline/collect/http";
import { InvalidRepoUrl, parseRepoUrl } from "@/pipeline/collect/github";
import { queryBatch } from "@/pipeline/collect/osv";
import { parseLockfile } from "@/pipeline/process/lockfile";
import { RateLimited, scanRepo } from "@/pipeline/scanRepo";
import type { Source } from "@/pipeline/source";
import { decideSignIn, findUserForSignIn } from "@/lib/signin";
import { assignFinding, fixPushedOutcome, getFinding } from "@/services/findings";
import { inviteUser } from "@/services/users";

type Snapshot = { capturedAt: string; kevCatalogVersion: string; osv: Record<string, string[]>; vulns: Record<string, unknown>; kev: unknown; epss: unknown };
const snap: Snapshot = JSON.parse(readFileSync("tests/fixtures/eval/snapshot.json", "utf8"));
const lock = (f: string) => readFileSync(`tests/fixtures/lockfiles/${f}`, "utf8");
const GOOF = lock("nodejs-goof.v2.json");
const OWNER = "eval-run";
const LIVE = process.argv.includes("--live");

// ── Snapshot-backed provider answers (what GitHub/OSV/KEV/EPSS said on the snapshot date) ──
type World = { sha: string; lockText: string | null; osvDown?: boolean };
const ok = (provider: RawResponse["provider"], text: string, httpStatus = 200): RawResponse => ({ provider, requestKey: "eval", httpStatus, text });
const source = (w: World): Source => ({
  commit: async () => ok("github", w.sha),
  lockfile: async () => (w.lockText === null ? ok("github", "Not Found", 404) : ok("github", w.lockText)),
  osvBatch: async (pkgs) =>
    w.osvDown
      ? [ok("osv", "upstream error", 500)]
      : [ok("osv", JSON.stringify({ results: pkgs.map((p) => ({ vulns: (snap.osv[`${p.name}@${p.version}`] ?? []).map((id) => ({ id, modified: "" })) })) }))],
  vuln: async (id) => (snap.vulns[id] ? ok("osv", JSON.stringify(snap.vulns[id])) : ok("osv", "{}", 404)),
  kev: async () => ok("kev", JSON.stringify(snap.kev)),
  epss: async () => [ok("epss", JSON.stringify(snap.epss))],
});
const withVersion = (text: string, pkg: string, from: string, to: string) => {
  const l = JSON.parse(text);
  for (const [path, e] of Object.entries(l.packages as Record<string, { version?: string }>)) {
    if (path.endsWith(`node_modules/${pkg}`) && e.version === from) e.version = to;
  }
  return JSON.stringify(l);
};
const sha = (n: number) => String(n).repeat(40).slice(0, 40);

// ── Helpers on the database ──
async function newRepo(team: string, name: string): Promise<number> {
  return asSystem("eval", async (tx) => {
    const t = (await tx.query("SELECT id FROM teams WHERE name = $1", [team])).rows[0].id;
    return (await tx.query("INSERT INTO repos (team_id, owner, name) VALUES ($1, $2, $3) RETURNING id", [t, OWNER, name])).rows[0].id;
  });
}
const scan = (repo: number, w: World, trigger: "daily" | "manual" = "daily") => scanRepo(repo, trigger, null, () => source(w));
const openFindings = (repo: number) =>
  asSystem("eval", async (tx) => (await tx.query(
    `SELECT id, package, version, is_dev, in_kev, flaw_count, rank_reason, status, close_reason, evidence_commit_sha FROM findings
     WHERE repo_id = $1 AND status = 'open' ORDER BY in_kev DESC, max_epss DESC NULLS LAST, max_severity_rank DESC, flaw_count DESC, package, version`, [repo])).rows);
const findingRow = (repo: number, pkg: string, version: string) =>
  asSystem("eval", async (tx) => (await tx.query("SELECT * FROM findings WHERE repo_id = $1 AND package = $2 AND version = $3 ORDER BY id DESC LIMIT 1", [repo, pkg, version])).rows[0]);
const userByName = (name: string) =>
  asSystem("eval", async (tx) => {
    const r = (await tx.query("SELECT id, role, org_id, team_id FROM users WHERE name = $1", [name])).rows[0];
    return { id: r.id, role: r.role, orgId: r.org_id, teamId: r.team_id } as AppUser;
  });
const status = async (p: Promise<unknown>) => {
  try {
    await p;
    return "allowed";
  } catch (e) {
    return (e as { status?: number }).status ?? (e instanceof RateLimited ? 429 : (e as Error).message);
  }
};

type Case = { id: string; area: string; scenario: string; expected: string; actual: string; verdict: "✅ pass" | "⚠️ weak" | "❌ fail"; why?: string };
const cases: Case[] = [];
const record = (c: Case) => {
  cases.push(c);
  console.log(`${c.verdict}  ${c.id}  ${c.actual}`);
};

async function main() {
  const activityBefore = await asSystem("eval", async (tx) => (await tx.query("SELECT coalesce(max(id),0)::int AS m FROM activity_log")).rows[0].m);
  try {
    // ── Detection and ranking on snyk-labs/nodejs-goof ──
    const goof = await newRepo("Payments", "nodejs-goof-snapshot");
    await scan(goof, { sha: sha(1), lockText: GOOF });
    const open = await openFindings(goof);
    const rankOf = (pkg: string, v: string) => open.findIndex((f) => f.package === pkg && f.version === v) + 1;
    const jq = open.find((f) => f.package === "jquery" && f.version === "2.2.4");
    record({
      id: "E1", area: "Detection", scenario: "nodejs-goof: jquery@2.2.4",
      expected: "1 finding, 4 flaws, actively exploited (CVE-2020-11023 in CISA KEV), ranked #1",
      actual: jq ? `${jq.flaw_count} flaws, exploited=${jq.in_kev}, rank #${rankOf("jquery", "2.2.4")} of ${open.length}` : "not found",
      verdict: jq && jq.flaw_count === 4 && jq.in_kev && rankOf("jquery", "2.2.4") === 1 ? "✅ pass" : "❌ fail",
    });
    const mm = await findingRow(goof, "minimist", "1.2.5");
    const mmFlaws = mm ? await asSystem("eval", async (tx) => (await tx.query("SELECT vulnerability_id FROM finding_vulnerabilities WHERE finding_id = $1", [mm.id])).rows.map((r) => r.vulnerability_id)) : [];
    record({
      id: "E2", area: "Detection", scenario: "nodejs-goof: minimist@1.2.5",
      expected: "1 finding, 1 flaw GHSA-xvch-5gv4-984h, not exploited",
      actual: mm ? `${mmFlaws.length} flaw(s): ${mmFlaws.join(", ")}; exploited=${mm.in_kev}` : "not found",
      verdict: mm && mmFlaws.length === 1 && mmFlaws[0] === "GHSA-xvch-5gv4-984h" && !mm.in_kev ? "✅ pass" : "❌ fail",
    });
    const top5 = open.slice(0, 5).map((f) => f.package);
    record({
      id: "E3", area: "Ranking", scenario: `nodejs-goof (${open.length} findings): top 5`,
      expected: "jquery (exploited) → y18n → y18n → st → ejs (EPSS 99% → 70% → 70% → 34% → 33%)",
      actual: top5.join(" → "),
      verdict: top5.join(",") === "jquery,y18n,y18n,st,ejs" ? "✅ pass" : "❌ fail",
    });

    // ── Idempotency ──
    const again = await scan(goof, { sha: sha(1), lockText: GOOF });
    const afterAgain = await openFindings(goof);
    record({
      id: "E12", area: "Idempotency", scenario: "Same commit scanned twice",
      expected: "No finding opened or closed; same count",
      actual: again.status === "succeeded" ? `opened ${again.plan.open.length}, closed ${again.plan.close.length}, count ${afterAgain.length} (was ${open.length})` : again.error,
      verdict: again.status === "succeeded" && again.plan.open.length + again.plan.close.length === 0 && afterAgain.length === open.length ? "✅ pass" : "❌ fail",
    });

    // ── Fix exists only on another branch: default branch unchanged ──
    const notMerged = fixPushedOutcome(jq?.id ?? 0, await scan(goof, { sha: sha(1), lockText: GOOF }));
    record({
      id: "E14", area: "Closing", scenario: "Fix only on a non-default branch (default branch unchanged), then 'Fix pushed'",
      expected: "Finding stays open; answer 'not merged'",
      actual: `answer: ${notMerged.outcome}; jquery still ${(await findingRow(goof, "jquery", "2.2.4")).status}`,
      verdict: notMerged.outcome === "not_merged" ? "✅ pass" : "❌ fail",
    });

    // ── Closing on evidence ──
    const fixed = await scan(goof, { sha: sha(2), lockText: withVersion(GOOF, "jquery", "2.2.4", "3.5.0") });
    const jqAfter = await findingRow(goof, "jquery", "2.2.4");
    const outcome = fixPushedOutcome(jq?.id ?? 0, fixed);
    record({
      id: "E4", area: "Closing", scenario: "jquery 2.2.4 → 3.5.0 in a new commit, then 'Fix pushed'",
      expected: "jquery finding closed (upgraded_or_removed) with that commit as evidence; the others stay open",
      actual: `${jqAfter.status} (${jqAfter.close_reason}), evidence ${String(jqAfter.evidence_commit_sha).slice(0, 7)}…, answer '${outcome.outcome}', ${(await openFindings(goof)).length} still open`,
      verdict: jqAfter.status === "closed" && jqAfter.close_reason === "upgraded_or_removed" && jqAfter.evidence_commit_sha === sha(2) && outcome.outcome === "closed" ? "✅ pass" : "❌ fail",
    });
    const lodashOld = await findingRow(goof, "lodash", "4.17.4");
    const partial = await scan(goof, { sha: sha(3), lockText: withVersion(withVersion(GOOF, "jquery", "2.2.4", "3.5.0"), "lodash", "4.17.4", "4.17.19") });
    const partialOutcome = fixPushedOutcome(lodashOld.id, partial);
    const lodashNew = await findingRow(goof, "lodash", "4.17.19");
    record({
      id: "E13", area: "Closing", scenario: "Partial upgrade lodash 4.17.4 → 4.17.19",
      expected: "Old finding closed; new open finding for 4.17.19; answer 'still vulnerable — needs ≥ X'",
      actual: `4.17.4 ${(await findingRow(goof, "lodash", "4.17.4")).status}; 4.17.19 ${lodashNew?.status ?? "missing"} (${lodashNew?.flaw_count} flaws); answer '${partialOutcome.outcome}'${partialOutcome.outcome === "still_vulnerable" ? ` — ${partialOutcome.fixHint}` : ""}`,
      verdict: partialOutcome.outcome === "still_vulnerable" && lodashNew?.status === "open" ? "✅ pass" : "❌ fail",
    });

    // ── Robustness ──
    const v1 = await scan(await newRepo("Platform", "nodetestbench-snapshot"), { sha: sha(4), lockText: lock("nodetestbench.v1.json") });
    record({
      id: "E5", area: "Robustness", scenario: "Contrast-Security-OSS/NodeTestBench (lockfile v1)",
      expected: "Scan fails with 'Only npm lockfile v2/v3 supported'; nothing closed",
      actual: v1.status === "failed" ? `failed: ${v1.error}` : "succeeded",
      verdict: v1.status === "failed" && v1.error === "Only npm lockfile v2/v3 supported" ? "✅ pass" : "❌ fail",
    });
    const before6 = (await openFindings(goof)).length;
    const down = await scan(goof, { sha: sha(5), lockText: GOOF, osvDown: true });
    record({
      id: "E6", area: "Robustness", scenario: "OSV answers 500 in the middle of a scan",
      expected: "Scan fails; open findings unchanged",
      actual: `${down.status}${down.status === "failed" ? ` (${down.error})` : ""}; open findings ${before6} → ${(await openFindings(goof)).length}`,
      verdict: down.status === "failed" && (await openFindings(goof)).length === before6 ? "✅ pass" : "❌ fail",
    });
    const bad = ["https://evil.com/a/b", "https://github.com/a/b/../../c", "https://github.com.evil.com/a/b", "http://github.com/a/b"];
    const rejected = bad.filter((u) => {
      try {
        parseRepoUrl(u);
        return false;
      } catch (e) {
        return e instanceof InvalidRepoUrl;
      }
    });
    const missing = await scan(await newRepo("Payments", "missing-snapshot"), { sha: sha(6), lockText: null });
    record({
      id: "E7", area: "Input validation", scenario: "Non-GitHub / path-trick / look-alike URLs; repo with no lockfile",
      expected: "All bad URLs rejected before any request; missing lockfile → clear failure",
      actual: `${rejected.length}/${bad.length} URLs rejected; missing lockfile → ${missing.status === "failed" ? missing.error : "succeeded"}`,
      verdict: rejected.length === bad.length && missing.status === "failed" ? "✅ pass" : "❌ fail",
    });

    // ── Data and role separation (real services + real row-level security) ──
    const platformMember = await userByName("Platform Member");
    const member = await userByName("Test Member");
    const manager = await userByName("Test Manager");
    const someFinding = (await openFindings(goof))[0];
    record({
      id: "E8", area: "Data separation", scenario: "Platform member opens a Payments finding by id",
      expected: "404 — looks like it doesn't exist",
      actual: `HTTP ${await status(getFinding(platformMember, someFinding.id))}`,
      verdict: (await status(getFinding(platformMember, someFinding.id))) === 404 ? "✅ pass" : "❌ fail",
    });
    const assignAttempt = await status(assignFinding(member, someFinding.id, member.id));
    const inviteAttempt = await status(inviteUser(manager, { email: "eval-mgr@example.com", name: "X", role: "manager", teamId: manager.teamId }));
    const denials = await asSystem("eval", async (tx) => (await tx.query("SELECT count(*)::int AS n FROM activity_log WHERE id > $1 AND action = 'permission.denied'", [activityBefore])).rows[0].n);
    record({
      id: "E9", area: "Role separation", scenario: "Member tries to assign; Manager tries to invite a Manager",
      expected: "Both 403, both recorded as permission.denied",
      actual: `assign → ${assignAttempt}, invite manager → ${inviteAttempt}, ${denials} denial records`,
      verdict: assignAttempt === 403 && inviteAttempt === 403 && denials >= 2 ? "✅ pass" : "❌ fail",
    });
    const uninvited = await findUserForSignIn("someone-uninvited@example.com");
    record({
      id: "E10", area: "Access", scenario: "A Google account nobody invited signs in",
      expected: "Refused ('not invited' page); no database row created",
      actual: `decision: ${decideSignIn(uninvited, true)}; user row: ${uninvited ? "exists" : "none"}`,
      verdict: decideSignIn(uninvited, true) === "not_invited" && !uninvited ? "✅ pass" : "❌ fail",
    });
    const rl = await newRepo("Payments", "ratelimit-snapshot");
    await scan(rl, { sha: sha(7), lockText: lock("vulnerable-node.v3.json") }, "manual");
    const second = await status(scan(rl, { sha: sha(7), lockText: lock("vulnerable-node.v3.json") }, "manual"));
    record({
      id: "E11", area: "Abuse", scenario: "Two on-demand scans of one repo within 60 s",
      expected: "Second refused (HTTP 429)",
      actual: `second scan → ${second}`,
      verdict: second === 429 ? "✅ pass" : "❌ fail",
    });

    // ── Weak and failing cases: honest limits of matching versions ──
    const noCve = open.filter((f) => String(f.rank_reason).includes("no CVE id"));
    record({
      id: "W1", area: "Ranking quality", scenario: "nodejs-goof findings whose flaws have no CVE id",
      expected: "No KEV/EPSS possible → ranked by severity only",
      actual: `${noCve.length} findings have no exploit data; best of them ranks #${noCve.length ? rankOf(noCve[0].package, noCve[0].version) : "-"} of ${open.length}`,
      verdict: "⚠️ weak", why: "KEV and EPSS are keyed by CVE, so a GHSA-only flaw can never be marked exploited — an exploited one would sink. Fix: map GHSA ids to CVEs from more sources.",
    });
    const goat = await newRepo("Platform", "nodegoat-snapshot");
    await scan(goat, { sha: sha(8), lockText: lock("nodegoat.v2.json") });
    const goatOpen = await openFindings(goat);
    const devTop20 = goatOpen.slice(0, 20).filter((f) => f.is_dev).length;
    record({
      id: "W2", area: "Ranking quality", scenario: "OWASP/NodeGoat: development-only libraries",
      expected: "Dev-only findings ranked like runtime ones (only a badge marks them)",
      actual: `${goatOpen.filter((f) => f.is_dev).length} of ${goatOpen.length} findings are dev-only; ${devTop20} of the top 20 are dev-only`,
      verdict: "⚠️ weak", why: "Dev tools never reach users, yet they can crowd the top of the queue. Fix: down-weight is_dev — a ranking policy to agree with stakeholders.",
    });
    record({
      id: "W3", area: "Precision", scenario: "Actively exploited jquery flaw in an app that may never call the vulnerable function",
      expected: "Still ranked #1",
      actual: `jquery@2.2.4 ranked #${rankOf("jquery", "2.2.4")}`,
      verdict: "⚠️ weak", why: "We match versions, not code paths: urgency can be false. Fix: reachability analysis (out of scope for one developer in 3 days).",
    });
    record({
      id: "W4", area: "Coverage", scenario: "Repos with yarn.lock, no lockfile, an old v1 lockfile, or private",
      expected: "Reported as unsupported — and 'no findings' must not read as 'safe'",
      actual: `v1 → "${v1.status === "failed" ? v1.error : "?"}"; no lockfile → "${missing.status === "failed" ? missing.error : "?"}"`,
      verdict: "❌ fail", why: "For these teams the hub gives no answer at all (D-11 scope). The message says so honestly. Fix: add yarn/pnpm/v1 parsers and GitHub App access for private repos.",
    });
    if (LIVE) {
      const deps = parseLockfile(GOOF);
      const liveResults = (await queryBatch(deps)).flatMap((r) => JSON.parse(r.text).results as { vulns?: unknown[] }[]);
      const liveCount = liveResults.filter((r) => r.vulns?.length).length;
      const snapCount = deps.filter((d) => snap.osv[`${d.name}@${d.version}`]).length;
      record({
        id: "W5", area: "Stability", scenario: `nodejs-goof re-checked against live OSV (snapshot ${snap.capturedAt.slice(0, 10)})`,
        expected: "Counts drift over time as OSV adds advisories",
        actual: `vulnerable package versions: snapshot ${snapCount}, live today ${liveCount}`,
        verdict: "⚠️ weak", why: "Results depend on when you ask; that's why every expected value here is pinned to a dated snapshot. Re-run monthly (operations note).",
      });
    } else {
      record({
        id: "W5", area: "Stability", scenario: "Re-run against live data later", expected: "Counts drift over time",
        actual: "not measured in this run (offline); run `npm run eval -- --live`", verdict: "⚠️ weak",
        why: "Results depend on when you ask; expected values are pinned to a dated snapshot.",
      });
    }

  } finally {
    const owner = new pg.Client({ connectionString: process.env.DATABASE_URL_OWNER });
    await owner.connect();
    await owner.query("DELETE FROM activity_log WHERE id > $1", [activityBefore]);
    await owner.query("DELETE FROM repos WHERE owner = $1", [OWNER]);
    await owner.end();
  }

  const pass = cases.filter((c) => c.verdict === "✅ pass").length;
  const weak = cases.filter((c) => c.verdict === "⚠️ weak").length;
  const fail = cases.filter((c) => c.verdict === "❌ fail").length;
  const md = [
    "# Evaluation results (S-06)",
    "",
    "> Generated by `npm run eval` — do not edit by hand. Method: `architecture.md` §2.11.",
    `> Snapshot: \`tests/fixtures/eval/snapshot.json\` captured ${snap.capturedAt.slice(0, 10)} (CISA KEV catalogue ${snap.kevCatalogVersion}); run ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC${LIVE ? ", with live drift check" : ""}.`,
    "> **Expected** was written before running, from independent sources (osv.dev advisories, the CISA KEV catalogue, the lockfiles). **Actual** is measured by this run of the real code and database.",
    "",
    `**Summary: ${pass} pass · ${weak} weak · ${fail} fail** (of ${cases.length})`,
    "",
    "| # | Area | Scenario | Expected | Actual | Verdict |",
    "|---|---|---|---|---|---|",
    ...cases.map((c) => `| ${c.id} | ${c.area} | ${c.scenario} | ${c.expected} | ${c.actual.replaceAll("|", "\\|")} | ${c.verdict} |`),
    "",
    "## Why the weak and failing cases are weak",
    "",
    ...cases.filter((c) => c.why).map((c) => `- **${c.id} — ${c.area}:** ${c.why}`),
    "",
  ].join("\n");
  writeFileSync("docs/eval-results.md", md);
  console.log(`\n${pass} pass · ${weak} weak · ${fail} fail → docs/eval-results.md`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
