import { asSystem } from "@/lib/db";
import { epssRequests, fetchEpss } from "./collect/epss";
import { fetchLatestCommit, fetchLockfile, type RepoRef } from "./collect/github";
import { ProviderError, type Provider, type RawResponse } from "./collect/http";
import { fetchKevCatalog } from "./collect/kev";
import { batchRequests, fetchVuln, queryBatch, type PackageVersion } from "./collect/osv";
import { isFresh, latestRaw, saveRaw } from "./store/raw";

// Where scanRepo gets provider answers from. Two implementations of one interface:
//  - liveSource:   ask the real providers, and SAVE every answer to raw_responses first (D-28 "raw first")
//  - storedSource: replay answers already saved (reprocess after a bug fix — no network at all)
// Tests pass their own source built from fixtures, so a whole scan runs without the internet.
export type Source = {
  commit(repo: RepoRef): Promise<RawResponse>;
  lockfile(repo: RepoRef, sha: string): Promise<RawResponse>;
  osvBatch(packages: PackageVersion[]): Promise<RawResponse[]>;
  vuln(id: string, modified?: string): Promise<RawResponse>; // modified = OSV's last-change time from the batch answer
  kev(): Promise<RawResponse>;
  epss(cves: string[]): Promise<RawResponse[]>;
};

export function liveSource(scanRunId: number): Source {
  const save = async (raw: RawResponse) => {
    await asSystem("save raw", (tx) => saveRaw(tx, raw, scanRunId));
    return raw;
  };
  return {
    commit: async (repo) => save(await fetchLatestCommit(repo)),
    lockfile: async (repo, sha) => save(await fetchLockfile(repo, sha)),
    osvBatch: async (packages) => Promise.all((await queryBatch(packages)).map(save)),
    // B-02 improvement (D-21): OSV's batch answer says when each flaw last changed. If we already stored that
    // flaw's details and they're not older, reuse them instead of asking again. OSV_DETAIL_CACHE=off disables
    // it (used to measure the difference, docs/bonus.md).
    vuln: async (id, modified) => {
      if (modified && process.env.OSV_DETAIL_CACHE !== "off") {
        const stored = await asSystem("osv detail cache", (tx) => latestRaw(tx, "osv", `osv:vuln:${id}`));
        const storedModified = (stored?.body as { modified?: string } | undefined)?.modified;
        if (stored?.httpStatus === 200 && storedModified && Date.parse(storedModified) >= Date.parse(modified)) {
          return { provider: "osv", requestKey: `osv:vuln:${id}`, httpStatus: 200, text: JSON.stringify(stored.body) };
        }
      }
      return save(await fetchVuln(id));
    },
    // The KEV catalogue is the same for everyone: re-download at most once a day (architecture rule 5).
    kev: async () => {
      const stored = await asSystem("kev freshness", (tx) => latestRaw(tx, "kev", "kev:catalog"));
      if (stored && isFresh(stored, 24) && stored.httpStatus === 200) {
        return { provider: "kev", requestKey: "kev:catalog", httpStatus: 200, text: JSON.stringify(stored.body) };
      }
      return save(await fetchKevCatalog());
    },
    epss: async (cves) => Promise.all((await fetchEpss(cves)).map(save)),
  };
}

export function storedSource(commitSha: string): Source {
  const replay = async (provider: Provider, key: string): Promise<RawResponse> => {
    const stored = await asSystem("replay raw", (tx) => latestRaw(tx, provider, key));
    if (!stored) throw new ProviderError(provider, `no stored answer for ${key} — scan live first`);
    return { provider, requestKey: key, httpStatus: stored.httpStatus, text: JSON.stringify(stored.body) };
  };
  return {
    commit: async () => ({ provider: "github", requestKey: "replay", httpStatus: 200, text: commitSha }),
    lockfile: (repo, sha) => replay("github", `github:lockfile:${repo.owner}/${repo.name}@${sha}`),
    osvBatch: (packages) => Promise.all(batchRequests(packages).map((r) => replay("osv", r.key))),
    vuln: (id) => replay("osv", `osv:vuln:${id}`),
    kev: () => replay("kev", "kev:catalog"),
    epss: (cves) => Promise.all(epssRequests(cves).map((r) => replay("epss", r.key))),
  };
}
