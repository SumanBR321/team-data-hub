// Step 3.6 demo: call the 4 real providers once and store what they return in raw_responses.
// No parsing or findings yet (that is step 3.7/3.8). Run: npm run collect:demo
import { asSystem } from "@/lib/db";
import { fetchEpss } from "@/pipeline/collect/epss";
import { fetchLatestCommit, fetchLockfile, parseRepoUrl } from "@/pipeline/collect/github";
import type { RawResponse } from "@/pipeline/collect/http";
import { fetchKevCatalog } from "@/pipeline/collect/kev";
import { fetchVuln, queryBatch } from "@/pipeline/collect/osv";
import { saveRaw } from "@/pipeline/store/raw";

async function main() {
  const repo = parseRepoUrl(process.argv[2] ?? "https://github.com/snyk-labs/nodejs-goof");
  const collected: RawResponse[] = [];

  const commit = await fetchLatestCommit(repo);
  collected.push(commit);
  const sha = commit.text.trim();
  collected.push(await fetchLockfile(repo, sha));
  collected.push(...(await queryBatch([{ name: "jquery", version: "2.2.4" }, { name: "minimist", version: "1.2.5" }])));
  collected.push(await fetchVuln("GHSA-jpcq-cgw6-v4j6"));
  collected.push(await fetchKevCatalog());
  collected.push(...(await fetchEpss(["CVE-2020-11023", "CVE-2021-44906"])));

  // One transaction = one connection, so save one response at a time (never several queries at once).
  const ids = await asSystem("collect demo", async (tx) => {
    const out: number[] = [];
    for (const r of collected) out.push(await saveRaw(tx, r, null));
    return out;
  });
  console.table(
    collected.map((r, i) => ({ raw_id: ids[i], provider: r.provider, request_key: r.requestKey.slice(0, 60), status: r.httpStatus, bytes: r.text.length })),
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
