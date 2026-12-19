import { chunk, request, sha256, type CollectDeps, type RawResponse } from "./http";

// Provider 4 of 4: FIRST EPSS — the probability (0–1) that a CVE will be exploited in the next 30 days.

const EPSS = "https://api.first.org/data/v1/epss";
const BATCH_LIMIT = 80; // keeps the URL well under length limits
const CVE = /^CVE-\d{4}-\d{4,}$/;

// The batch requests for a CVE list (only valid ids, de-duplicated, sorted) and their stable keys.
export function epssRequests(cves: string[]): { key: string; list: string }[] {
  const valid = [...new Set(cves.filter((c) => CVE.test(c)))].sort();
  return chunk(valid, BATCH_LIMIT).map((part) => {
    const list = part.join(",");
    return { key: `epss:batch:${sha256(list)}`, list };
  });
}

// One raw response per batch of ≤ 80 CVEs. Anything that isn't a CVE id is dropped, never sent.
export async function fetchEpss(cves: string[], deps: CollectDeps = {}): Promise<RawResponse[]> {
  const responses: RawResponse[] = [];
  for (const { key, list } of epssRequests(cves)) {
    responses.push(await request("epss", key, `${EPSS}?cve=${list}`, {}, deps, 5 * 1024 * 1024));
  }
  return responses;
}
