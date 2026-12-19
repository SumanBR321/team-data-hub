import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asSystem } from "@/lib/db";
import type { RawResponse } from "@/pipeline/collect/http";
import { RateLimited, scanRepo } from "@/pipeline/scanRepo";
import type { Source } from "@/pipeline/source";

// Step 3.8 — whole scans against the real database, with a fake Source built from recorded provider
// answers (no network). Covers evaluation cases E4, E5, E6, E11, E12.

const SHA_1 = "1".repeat(40);
const SHA_2 = "2".repeat(40);
const MINIMIST_FLAW = "TEST-SCAN-MINIMIST";
const fixture = (f: string) => readFileSync(`tests/fixtures/providers/${f}`, "utf8");
const jqueryFlaw = JSON.parse(fixture("osv-vuln-GHSA-jpcq-cgw6-v4j6.json"));

// What the fake "providers" currently say. Tests change it between scans.
const world = {
  sha: SHA_1,
  packages: { jquery: "2.2.4", minimist: "1.2.5" } as Record<string, string>,
  lockfileVersion: 3,
  osvDown: false,
};
const flawsOf: Record<string, string[]> = { "jquery@2.2.4": [jqueryFlaw.id], "minimist@1.2.5": [MINIMIST_FLAW] };
const ok = (provider: RawResponse["provider"], text: string): RawResponse => ({ provider, requestKey: "test", httpStatus: 200, text });

const fakeSource = (): Source => ({
  commit: async () => ok("github", world.sha),
  lockfile: async () =>
    ok("github", JSON.stringify({
      lockfileVersion: world.lockfileVersion,
      packages: { "": {}, ...Object.fromEntries(Object.entries(world.packages).map(([n, v]) => [`node_modules/${n}`, { version: v }])) },
    })),
  osvBatch: async (pkgs) => {
    if (world.osvDown) return [{ provider: "osv", requestKey: "test", httpStatus: 500, text: "upstream error" }];
    return [ok("osv", JSON.stringify({ results: pkgs.map((p) => ({ vulns: (flawsOf[`${p.name}@${p.version}`] ?? []).map((id) => ({ id, modified: "2024-01-01T00:00:00Z" })) })) }))];
  },
  vuln: async (id) =>
    ok("osv", id === jqueryFlaw.id ? JSON.stringify(jqueryFlaw) : JSON.stringify({
      id, modified: "2024-01-01T00:00:00Z", database_specific: { severity: "CRITICAL" },
      affected: [{ package: { name: "minimist", ecosystem: "npm" }, ranges: [{ events: [{ introduced: "0" }, { fixed: "1.2.6" }] }] }],
    })),
  kev: async () => ok("kev", fixture("kev-subset.json")),
  epss: async () => [ok("epss", fixture("epss.json"))],
});

let repoId: number;
const scan = (trigger: "daily" | "manual" = "daily") => scanRepo(repoId, trigger, null, fakeSource);
const findings = () =>
  asSystem("test", async (tx) =>
    (await tx.query("SELECT id, package, version, status, close_reason, evidence_commit_sha, rank_reason FROM findings WHERE repo_id = $1 ORDER BY id", [repoId])).rows,
  );

describe.skipIf(!process.env.DATABASE_URL_JOB)("scanRepo — a whole scan, written to the database", () => {
  beforeAll(async () => {
    repoId = await asSystem("test", async (tx) => {
      const team = (await tx.query("SELECT id FROM teams WHERE name = 'Payments'")).rows[0].id;
      return (await tx.query("INSERT INTO repos (team_id, owner, name) VALUES ($1, 'scan-test', 'demo') RETURNING id", [team])).rows[0].id;
    });
  });

  afterAll(async () => {
    const owner = new pg.Client({ connectionString: process.env.DATABASE_URL_OWNER });
    await owner.connect();
    await owner.query("DELETE FROM activity_log WHERE team_id = (SELECT team_id FROM repos WHERE id = $1) AND (entity_type = 'scan_run' AND entity_id IN (SELECT id::text FROM scan_runs WHERE repo_id = $1) OR entity_type = 'finding' AND entity_id IN (SELECT id::text FROM findings WHERE repo_id = $1) OR entity_type = 'repo' AND entity_id = $1::text)", [repoId]);
    await owner.query("DELETE FROM repos WHERE id = $1", [repoId]); // cascades to scans, dependencies, findings, links
    await owner.query("DELETE FROM vulnerabilities WHERE id = $1", [MINIMIST_FLAW]);
    await owner.end();
  });

  it("first scan opens one finding per vulnerable package, exploited jquery explained", async () => {
    const result = await scan();
    expect(result.status).toBe("succeeded");
    const rows = await findings();
    expect(rows.map((r) => `${r.package}@${r.version}:${r.status}`)).toEqual(["jquery@2.2.4:open", "minimist@1.2.5:open"]);
    expect(rows[0].rank_reason).toMatch(/^Actively exploited/);
  });

  it("records the scan with its commit and per-stage timings, and logs what happened", async () => {
    const run = await asSystem("test", async (tx) => (await tx.query("SELECT status, commit_sha, timings_ms FROM scan_runs WHERE repo_id = $1 ORDER BY id LIMIT 1", [repoId])).rows[0]);
    expect([run.status, run.commit_sha]).toEqual(["succeeded", SHA_1]);
    expect(Object.keys(run.timings_ms).sort()).toEqual(["db", "epss", "github", "kev", "osv_batch", "osv_details"]);
    const actions = await asSystem("test", async (tx) => (await tx.query(
      "SELECT action, count(*)::int AS n FROM activity_log WHERE entity_type = 'finding' AND entity_id IN (SELECT id::text FROM findings WHERE repo_id = $1) GROUP BY action", [repoId])).rows);
    expect(actions).toEqual([{ action: "finding.opened", n: 2 }]);
  });

  it("scanning the same commit again changes nothing (E12)", async () => {
    const before = await findings();
    const result = await scan();
    expect(result.status === "succeeded" && result.plan.open.length + result.plan.close.length).toBe(0);
    expect(await findings()).toEqual(before);
  });

  it("OSV down mid-scan: the scan fails and no finding changes (E6)", async () => {
    const before = await findings();
    world.osvDown = true;
    const result = await scan();
    world.osvDown = false;
    expect(result).toMatchObject({ status: "failed", error: "OSV answered 500" });
    expect(await findings()).toEqual(before);
  });

  it("a v1 lockfile fails with a clear message and closes nothing (E5)", async () => {
    const before = await findings();
    world.lockfileVersion = 1;
    const result = await scan();
    world.lockfileVersion = 3;
    expect(result).toMatchObject({ status: "failed", error: "Only npm lockfile v2/v3 supported" });
    expect(await findings()).toEqual(before);
  });

  it("jquery upgraded to 3.5.0 in a new commit: closed with that commit as evidence; minimist stays open (E4)", async () => {
    world.sha = SHA_2;
    world.packages = { jquery: "3.5.0", minimist: "1.2.5" };
    await scan();
    const [jquery, minimist] = await findings();
    expect(jquery).toMatchObject({ status: "closed", close_reason: "upgraded_or_removed", evidence_commit_sha: SHA_2 });
    expect(minimist.status).toBe("open");
  });

  it("two on-demand scans within a minute: the second is refused (E11); the daily job is exempt", async () => {
    await scan("manual");
    await expect(scan("manual")).rejects.toThrow(RateLimited);
    expect((await scan("daily")).status).toBe("succeeded");
  });
});
