// Stage 6 — ENRICH flaws with CISA KEV (actively exploited) and FIRST EPSS (exploit probability).
// Pure functions over the stored raw answers (R-05).

export type KevIndex = Map<string, string>; // CVE → date added to KEV (YYYY-MM-DD)
export type EpssScore = { epss: number; percentile: number; date: string };
export type EpssIndex = Map<string, EpssScore>;

export function readKev(json: unknown): KevIndex {
  const list = (json as { vulnerabilities?: { cveID?: string; dateAdded?: string }[] }).vulnerabilities ?? [];
  return new Map(list.filter((v) => v.cveID && v.dateAdded).map((v) => [v.cveID!, v.dateAdded!]));
}

export function readEpss(answers: unknown[]): EpssIndex {
  const out: EpssIndex = new Map();
  for (const a of answers) {
    for (const d of (a as { data?: { cve: string; epss: string; percentile: string; date: string }[] }).data ?? []) {
      const epss = Number(d.epss);
      const percentile = Number(d.percentile);
      if (Number.isFinite(epss) && epss >= 0 && epss <= 1) out.set(d.cve, { epss, percentile, date: d.date }); // EPSS sends numbers as strings
    }
  }
  return out;
}
