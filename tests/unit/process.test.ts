import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readEpss, readKev } from "@/pipeline/process/enrich";
import { buildFindings, type FindingCandidate } from "@/pipeline/process/findings";
import { LockfileError, UNSUPPORTED_LOCKFILE, parseLockfile, type Dependency } from "@/pipeline/process/lockfile";
import { minimumFix, normaliseVuln, readBatchAnswers, type NormalisedVuln } from "@/pipeline/process/osv";
import { planReconcile } from "@/pipeline/process/reconcile";

// Step 3.7 — processing is pure (no network, no database), tested on REAL lockfiles and REAL
// provider answers recorded from the pinned public repos (docs/demo-repos.md).

const lockfile = (name: string) => readFileSync(`tests/fixtures/lockfiles/${name}`, "utf8");
const provider = (name: string) => JSON.parse(readFileSync(`tests/fixtures/providers/${name}`, "utf8"));

describe("parseLockfile", () => {
  it("reads snyk-labs/nodejs-goof (lockfile v2): 980 distinct package versions, 415 dev-only", () => {
    const deps = parseLockfile(lockfile("nodejs-goof.v2.json"));
    expect(deps).toHaveLength(980);
    expect(deps.filter((d) => d.isDev)).toHaveLength(415);
    expect(deps).toContainEqual({ name: "jquery", version: "2.2.4", isDev: false });
  });

  it("merges a version installed as both runtime and dev into one, not dev (D-48)", () => {
    const y18n = parseLockfile(lockfile("nodejs-goof.v2.json")).filter((d) => d.name === "y18n" && d.version === "3.2.1");
    expect(y18n).toEqual([{ name: "y18n", version: "3.2.1", isDev: false }]);
  });

  it("keeps scoped names whole (node_modules/@scope/name → @scope/name)", () => {
    const names = parseLockfile(lockfile("vulnerable-node.v3.json")).map((d) => d.name);
    expect(names).toContain("@mongodb-js/saslprep");
    expect(names.some((n) => n.includes("node_modules"))).toBe(false);
  });

  it("reads a lockfile v3 (cr0hn/vulnerable-node): 124 package versions", () => {
    expect(parseLockfile(lockfile("vulnerable-node.v3.json"))).toHaveLength(124);
  });

  it("rejects the old v1 format (Contrast-Security-OSS/NodeTestBench) — eval case E5", () => {
    expect(() => parseLockfile(lockfile("nodetestbench.v1.json"))).toThrow(UNSUPPORTED_LOCKFILE);
  });

  it("rejects text that isn't JSON", () => {
    expect(() => parseLockfile("<html>Not Found</html>")).toThrow(LockfileError);
  });

  it("skips the project itself, linked workspace folders and entries without a version", () => {
    const deps = parseLockfile(
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": { name: "app", version: "1.0.0" },
          "node_modules/local-lib": { link: true },
          "packages/ui": { version: "0.1.0" },
          "node_modules/broken": {},
          "node_modules/a": { version: "1.0.0", dev: true },
          "node_modules/b/node_modules/a": { version: "1.0.0", dev: true },
        },
      }),
    );
    expect(deps).toEqual([{ name: "a", version: "1.0.0", isDev: true }]);
  });
});

describe("OSV normalisation", () => {
  const jquery = normaliseVuln(provider("osv-vuln-GHSA-jpcq-cgw6-v4j6.json"));

  it("takes the CVE alias even when another alias comes first", () => {
    expect(jquery.cveId).toBe("CVE-2020-11023"); // the first alias is BIT-drupal-…
  });

  it("maps severity to a rank", () => {
    expect([jquery.severity, jquery.severityRank]).toEqual(["MODERATE", 2]);
  });

  it("finds the lowest fixed version above the installed one, npm only", () => {
    expect(minimumFix(jquery, "jquery", "2.2.4")).toBe("3.5.0");
    expect(minimumFix(jquery, "jquery", "3.5.0")).toBeNull(); // already fixed
    expect(jquery.affected.map((a) => a.name)).toEqual(["jquery"]); // the RubyGems "jquery-rails" entry is ignored
  });

  it("treats missing severity as UNKNOWN (rank 0) and notices withdrawn advisories", () => {
    const v = normaliseVuln({ id: "GHSA-x", modified: "2024-01-01T00:00:00Z", withdrawn: "2024-02-01T00:00:00Z" });
    expect([v.severity, v.severityRank, v.withdrawn, v.cveId]).toEqual(["UNKNOWN", 0, true, null]);
  });

  it("matches batch answers back to the packages asked, in order", () => {
    const asked: Dependency[] = [
      { name: "jquery", version: "2.2.4", isDev: false },
      { name: "minimist", version: "1.2.5", isDev: false },
      { name: "left-pad", version: "1.3.0", isDev: false },
    ];
    const byPackage = readBatchAnswers(asked, [provider("osv-querybatch.json")]);
    expect(byPackage.has("jquery@2.2.4")).toBe(true);
    expect(byPackage.get("minimist@1.2.5")?.map((v) => v.id)).toContain("GHSA-xvch-5gv4-984h");
    expect(byPackage.has("left-pad@1.3.0")).toBe(false); // no known flaws
  });

  it("refuses answers that don't line up with the question", () => {
    expect(() => readBatchAnswers([{ name: "a", version: "1", isDev: false }], [{ results: [] }])).toThrow(/answered 0 of 1/);
  });
});

describe("KEV and EPSS", () => {
  it("indexes KEV by CVE with the date it was added", () => {
    expect(readKev(provider("kev-subset.json")).get("CVE-2020-11023")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("turns EPSS strings into numbers and drops nonsense", () => {
    const epss = readEpss([provider("epss.json"), { data: [{ cve: "CVE-1", epss: "abc", percentile: "1", date: "x" }] }]);
    expect(epss.get("CVE-2020-11023")?.epss).toBe(0.84887); // value recorded in the fixture on 19 Dec 2026
    expect(epss.has("CVE-1")).toBe(false);
  });
});

// A flaw shaped like OSV's, for ranking rules that real fixtures don't cover.
const flaw = (over: Partial<NormalisedVuln> & { id: string; pkg: string; fixed?: string[] }): NormalisedVuln => ({
  cveId: null,
  summary: null,
  severity: "LOW",
  severityRank: 1,
  modified: "2024-01-01T00:00:00Z",
  withdrawn: false,
  affected: [{ name: over.pkg, fixed: over.fixed ?? [] }],
  ...over,
});

describe("buildFindings — group, rank, explain, fix hint", () => {
  const kev = readKev(provider("kev-subset.json"));
  const epss = readEpss([provider("epss.json")]);
  const jqueryVuln = normaliseVuln(provider("osv-vuln-GHSA-jpcq-cgw6-v4j6.json"));
  const deps: Dependency[] = [
    { name: "jquery", version: "2.2.4", isDev: false },
    { name: "lodash", version: "4.17.4", isDev: false },
    { name: "minimist", version: "1.2.5", isDev: true },
    { name: "safe", version: "1.0.0", isDev: false },
  ];
  const vulns = new Map<string, NormalisedVuln[]>([
    ["jquery@2.2.4", [jqueryVuln]],
    ["lodash@4.17.4", [
      flaw({ id: "L1", pkg: "lodash", severity: "CRITICAL", severityRank: 4, cveId: "CVE-2021-44906", fixed: ["4.17.12"] }),
      flaw({ id: "L2", pkg: "lodash", severity: "HIGH", severityRank: 3, fixed: ["4.17.21"] }),
    ]],
    ["minimist@1.2.5", [flaw({ id: "M1", pkg: "minimist", severity: "CRITICAL", severityRank: 4 })]],
  ]);
  const findings = buildFindings(deps, vulns, kev, epss);

  it("makes one finding per vulnerable package@version and none for safe ones", () => {
    expect(findings.map((f) => `${f.package}@${f.version}`)).toEqual(["jquery@2.2.4", "lodash@4.17.4", "minimist@1.2.5"]);
  });

  it("ranks the actively exploited one first and says why", () => {
    expect(findings[0].inKev).toBe(true);
    expect(findings[0].rankReason).toMatch(/^Actively exploited \(CISA KEV since \d{4}-\d{2}-\d{2}\) · \d+% chance of exploitation \(EPSS\) · MODERATE · 1 flaw$/);
    expect(findings[0].fixHint).toBe("Upgrade to ≥ 3.5.0");
  });

  it("groups several flaws and asks for the version that fixes all of them", () => {
    const lodash = findings[1];
    expect([lodash.flawCount, lodash.maxSeverityRank, lodash.fixHint]).toEqual([2, 4, "Upgrade to ≥ 4.17.21"]);
  });

  it("says when no fix exists, keeps the dev flag, and admits missing exploit data", () => {
    const minimist = findings[2];
    expect(minimist.fixHint).toBe("No fixed version published");
    expect(minimist.isDev).toBe(true);
    expect(minimist.rankReason).toContain("no CVE id, so no exploit data");
  });

  it("ignores withdrawn advisories", () => {
    const out = buildFindings(
      [{ name: "x", version: "1.0.0", isDev: false }],
      new Map([["x@1.0.0", [flaw({ id: "W", pkg: "x", withdrawn: true })]]]),
      kev,
      epss,
    );
    expect(out).toEqual([]);
  });
});

describe("planReconcile — open, update, close with evidence", () => {
  const cand = (pkg: string, version: string, fixHint = "Upgrade to ≥ 9.9.9"): FindingCandidate => ({
    package: pkg, version, isDev: false, inKev: false, kevDateAdded: null, maxEpss: null, maxSeverityRank: 2,
    flawCount: 1, rankReason: "MODERATE · 1 flaw", fixHint, flaws: [{ id: "X", fixedVersion: "9.9.9" }],
  });
  const dep = (name: string, version: string): Dependency => ({ name, version, isDev: false });

  it("first scan: everything found is opened", () => {
    const plan = planReconcile([], [cand("jquery", "2.2.4")], [dep("jquery", "2.2.4")]);
    expect(plan.open.map((c) => c.package)).toEqual(["jquery"]);
    expect([plan.update, plan.close]).toEqual([[], []]);
  });

  it("same scan again: only updates, nothing duplicated (idempotent, E12)", () => {
    const plan = planReconcile([{ id: 1, package: "jquery", version: "2.2.4" }], [cand("jquery", "2.2.4")], [dep("jquery", "2.2.4")]);
    expect([plan.open, plan.close]).toEqual([[], []]);
    expect(plan.update.map((u) => u.id)).toEqual([1]);
  });

  it("jquery upgraded to a safe version: closes as upgraded_or_removed (E4)", () => {
    const plan = planReconcile([{ id: 1, package: "jquery", version: "2.2.4" }], [], [dep("jquery", "3.5.0")]);
    expect(plan.close).toEqual([{ id: 1, reason: "upgraded_or_removed" }]);
    expect(plan.stillVulnerable).toEqual([]);
  });

  it("upgraded but still vulnerable: closes the old one, opens the new one, and says so (E13)", () => {
    const plan = planReconcile(
      [{ id: 7, package: "lodash", version: "4.17.4" }],
      [cand("lodash", "4.17.10", "Upgrade to ≥ 4.17.21")],
      [dep("lodash", "4.17.10")],
    );
    expect(plan.close).toEqual([{ id: 7, reason: "upgraded_or_removed" }]);
    expect(plan.open.map((c) => c.version)).toEqual(["4.17.10"]);
    expect(plan.stillVulnerable).toEqual([{ closedId: 7, package: "lodash", newVersion: "4.17.10", fixHint: "Upgrade to ≥ 4.17.21" }]);
  });

  it("same version still installed but no flaw listed any more: closes as advisory_changed", () => {
    const plan = planReconcile([{ id: 3, package: "qs", version: "6.5.1" }], [], [dep("qs", "6.5.1")]);
    expect(plan.close).toEqual([{ id: 3, reason: "advisory_changed" }]);
  });
});
