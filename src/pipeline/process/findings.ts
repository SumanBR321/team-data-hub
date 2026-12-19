import semver from "semver";
import type { EpssIndex, KevIndex } from "./enrich";
import type { Dependency } from "./lockfile";
import { minimumFix, type NormalisedVuln } from "./osv";

// Stage 7 — BUILD FINDINGS: one finding per vulnerable package@version (D-13), ranked, with its reason
// and a fix hint (B-03). Pure function (R-05).

export type FindingCandidate = {
  package: string;
  version: string;
  isDev: boolean;
  inKev: boolean;
  kevDateAdded: string | null;
  maxEpss: number | null;
  maxSeverityRank: number;
  flawCount: number;
  rankReason: string;
  fixHint: string;
  flaws: { id: string; fixedVersion: string | null }[];
};

const SEVERITY_NAME = ["UNKNOWN", "LOW", "MODERATE", "HIGH", "CRITICAL"];

// Rank order (architecture.md "Ranking"): exploited → higher EPSS → higher severity → more flaws.
// Ties are broken by name so the order is always the same (repeatable tests and demo).
export function compareFindings(a: FindingCandidate, b: FindingCandidate): number {
  return (
    Number(b.inKev) - Number(a.inKev) ||
    (b.maxEpss ?? -1) - (a.maxEpss ?? -1) ||
    b.maxSeverityRank - a.maxSeverityRank ||
    b.flawCount - a.flawCount ||
    a.package.localeCompare(b.package) ||
    a.version.localeCompare(b.version)
  );
}

function percent(p: number): string {
  const pct = p * 100;
  if (pct > 0 && pct < 1) return "<1%";
  return `${pct >= 10 ? Math.round(pct) : pct.toFixed(1).replace(/\.0$/, "")}%`;
}

export function buildFindings(
  deps: Dependency[],
  vulnsByPackage: Map<string, NormalisedVuln[]>, // key "name@version"
  kev: KevIndex,
  epss: EpssIndex,
): FindingCandidate[] {
  const out: FindingCandidate[] = [];
  for (const dep of deps) {
    const flaws = (vulnsByPackage.get(`${dep.name}@${dep.version}`) ?? []).filter((v) => !v.withdrawn);
    if (flaws.length === 0) continue;

    const kevDates = flaws.map((f) => (f.cveId ? kev.get(f.cveId) : undefined)).filter((d): d is string => !!d).sort();
    const scores = flaws.map((f) => (f.cveId ? epss.get(f.cveId)?.epss : undefined)).filter((s): s is number => s !== undefined);
    const maxEpss = scores.length ? Math.max(...scores) : null;
    const maxSeverityRank = Math.max(...flaws.map((f) => f.severityRank));
    const fixes = flaws.map((f) => ({ id: f.id, fixedVersion: minimumFix(f, dep.name, dep.version) }));

    // The reason is built from exactly the values that decide the rank, so it can't disagree with it.
    const reason: string[] = [];
    if (kevDates.length) reason.push(`Actively exploited (CISA KEV since ${kevDates[0]})`);
    if (maxEpss !== null) reason.push(`${percent(maxEpss)} chance of exploitation (EPSS)`);
    reason.push(maxSeverityRank ? SEVERITY_NAME[maxSeverityRank] : "severity unknown");
    reason.push(flaws.length === 1 ? "1 flaw" : `${flaws.length} flaws`);
    if (flaws.every((f) => !f.cveId)) reason.push("no CVE id, so no exploit data"); // weak case W1, said openly

    // Fixing ALL flaws needs the highest of the per-flaw minimum fixed versions.
    const fixHint = fixes.some((f) => !f.fixedVersion)
      ? "No fixed version published"
      : `Upgrade to ≥ ${fixes.map((f) => f.fixedVersion!).sort(semver.rcompare)[0]}`;

    out.push({
      package: dep.name,
      version: dep.version,
      isDev: dep.isDev,
      inKev: kevDates.length > 0,
      kevDateAdded: kevDates[0] ?? null,
      maxEpss,
      maxSeverityRank,
      flawCount: flaws.length,
      rankReason: reason.join(" · "),
      fixHint,
      flaws: fixes,
    });
  }
  return out.sort(compareFindings);
}
