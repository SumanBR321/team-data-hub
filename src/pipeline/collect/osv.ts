import { ProviderError, chunk, request, sha256, type CollectDeps, type RawResponse } from "./http";

// Provider 2 of 4: OSV.dev — which package versions have known flaws, and the details of each flaw.

export type PackageVersion = { name: string; version: string };

const OSV = "https://api.osv.dev/v1";
const BATCH_LIMIT = 900; // OSV accepts up to 1,000 queries per batch; stay under it

// The batch requests for a package list: same packages → same body → same key, so the stored-raw
// replay (reprocess) can find exactly the answers a live scan saved.
export function batchRequests(packages: PackageVersion[]): { key: string; body: string }[] {
  return chunk(packages, BATCH_LIMIT).map((part) => {
    const body = JSON.stringify({
      queries: part.map((p) => ({ package: { name: p.name, ecosystem: "npm" }, version: p.version })),
    });
    return { key: `osv:querybatch:${sha256(body)}`, body };
  });
}

// Asks "which of these name@version have flaws?". Returns one raw response per batch of ≤ 900.
// The answer contains only flaw ids + modified times; details come from fetchVuln.
export async function queryBatch(packages: PackageVersion[], deps: CollectDeps = {}): Promise<RawResponse[]> {
  const responses: RawResponse[] = [];
  for (const { key, body } of batchRequests(packages)) {
    responses.push(
      await request("osv", key, `${OSV}/querybatch`, { method: "POST", headers: { "Content-Type": "application/json" }, body }, deps, 50 * 1024 * 1024),
    );
  }
  return responses;
}

// Full details of one flaw: CVE aliases, severity, fixed versions, withdrawn flag.
export async function fetchVuln(id: string, deps: CollectDeps = {}): Promise<RawResponse> {
  if (!/^[A-Za-z0-9._:-]{3,100}$/.test(id)) throw new ProviderError("osv", `invalid vulnerability id "${id}"`);
  return request("osv", `osv:vuln:${id}`, `${OSV}/vulns/${encodeURIComponent(id)}`, {}, deps, 5 * 1024 * 1024);
}
