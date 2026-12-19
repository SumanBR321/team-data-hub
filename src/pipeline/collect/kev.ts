import { request, type CollectDeps, type RawResponse } from "./http";

// Provider 3 of 4: CISA Known Exploited Vulnerabilities — CVEs that attackers are actively exploiting.
// One ~2 MB file for everyone; the pipeline downloads it at most once a day (architecture.md §1.3 rule 5).

export const KEV_URL = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";

export function fetchKevCatalog(deps: CollectDeps = {}): Promise<RawResponse> {
  return request("kev", "kev:catalog", KEV_URL, { headers: { "User-Agent": "team-data-hub" } }, deps, 20 * 1024 * 1024);
}
