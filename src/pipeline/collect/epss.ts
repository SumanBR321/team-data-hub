import { chunk, request, sha256, type CollectDeps, type RawResponse } from "./http";

// Provider 4 of 4: FIRST EPSS — the probability (0–1) that a CVE will be exploited in the next 30 days.

const EPSS = "https://api.first.org/data/v1/epss";
const BATCH_LIMIT = 80; // keeps the URL well under length limits
const CVE = /^CVE-\d{4}-\d{4,}$/;

// One raw response per batch of ≤ 80 CVEs. Anything that isn't a CVE id is dropped, never sent.
export async function fetchEpss(cves: string[], deps: CollectDeps = {}): Promise<RawResponse[]> {
  const valid = [...new Set(cves.filter((c) => CVE.test(c)))].sort();
  const responses: RawResponse[] = [];
  for (const part of chunk(valid, BATCH_LIMIT)) {
    const list = part.join(",");
    responses.push(
      await request("epss", `epss:batch:${sha256(list)}`, `${EPSS}?cve=${list}`, {}, deps, 5 * 1024 * 1024),
    );
  }
  return responses;
}
