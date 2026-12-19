import semver from "semver";
import type { Dependency } from "./lockfile";

// Stage 5 — NORMALISE OSV answers. Pure functions (R-05).

export const SEVERITY_RANK: Record<string, number> = { CRITICAL: 4, HIGH: 3, MODERATE: 2, LOW: 1 };

export type NormalisedVuln = {
  id: string; // OSV id, e.g. GHSA-jpcq-cgw6-v4j6
  cveId: string | null; // first CVE alias; null for ~9% of flaws → no KEV/EPSS possible (weak case W1)
  summary: string | null; // untrusted provider text: stored as plain text, never rendered as HTML
  severity: string; // CRITICAL / HIGH / MODERATE / LOW / UNKNOWN
  severityRank: number; // 4..0
  modified: string; // OSV's last-modified time (lets us skip re-fetching unchanged flaws)
  withdrawn: boolean;
  affected: { name: string; fixed: string[] }[]; // per affected npm package, the versions that fix it
};

type OsvVuln = {
  id: string;
  aliases?: string[];
  summary?: string;
  modified: string;
  withdrawn?: string;
  database_specific?: { severity?: string };
  affected?: { package?: { name?: string; ecosystem?: string }; ranges?: { events?: { fixed?: string }[] }[] }[];
};

export function normaliseVuln(json: unknown): NormalisedVuln {
  const v = json as OsvVuln;
  const severity = (v.database_specific?.severity ?? "").toUpperCase();
  return {
    id: v.id,
    cveId: (v.aliases ?? []).find((a) => /^CVE-\d{4}-\d{4,}$/.test(a)) ?? null,
    summary: typeof v.summary === "string" ? v.summary.slice(0, 500) : null,
    severity: SEVERITY_RANK[severity] ? severity : "UNKNOWN",
    severityRank: SEVERITY_RANK[severity] ?? 0,
    modified: v.modified,
    withdrawn: Boolean(v.withdrawn),
    affected: (v.affected ?? [])
      .filter((a) => a.package?.ecosystem === "npm" && a.package.name)
      .map((a) => ({
        name: a.package!.name!,
        fixed: (a.ranges ?? []).flatMap((r) => (r.events ?? []).map((e) => e.fixed).filter((f): f is string => !!f)),
      })),
  };
}

// The lowest version that fixes this flaw for this package and is ABOVE the installed version; null = no fix.
export function minimumFix(vuln: NormalisedVuln, pkg: string, installed: string): string | null {
  const fixes = vuln.affected
    .filter((a) => a.name === pkg)
    .flatMap((a) => a.fixed)
    .filter((f) => semver.valid(f) && semver.valid(installed) && semver.gt(f, installed))
    .sort(semver.compare);
  return fixes[0] ?? null;
}

// Reads OSV querybatch answers (in the same order as the packages asked) →
// for each vulnerable "name@version", the ids of its flaws and OSV's modified time for each.
export function readBatchAnswers(asked: Dependency[], answers: unknown[]): Map<string, { id: string; modified: string }[]> {
  const results = answers.flatMap((a) => (a as { results?: { vulns?: { id: string; modified: string }[] }[] }).results ?? []);
  if (results.length !== asked.length) throw new Error(`OSV answered ${results.length} of ${asked.length} queries`);
  const out = new Map<string, { id: string; modified: string }[]>();
  results.forEach((r, i) => {
    if (r.vulns?.length) out.set(`${asked[i].name}@${asked[i].version}`, r.vulns);
  });
  return out;
}
