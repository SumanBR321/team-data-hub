// Step 3.7 demo: run the processing stages on a real lockfile with live provider answers and print
// the ranked fix list. Nothing is saved (orchestration + database writes are step 3.8).
// Run: npm run process:demo  (default: the pinned nodejs-goof fixture)
import { readFileSync } from "node:fs";
import { fetchEpss } from "@/pipeline/collect/epss";
import { fetchKevCatalog } from "@/pipeline/collect/kev";
import { fetchVuln, queryBatch } from "@/pipeline/collect/osv";
import { readEpss, readKev } from "@/pipeline/process/enrich";
import { buildFindings } from "@/pipeline/process/findings";
import { parseLockfile } from "@/pipeline/process/lockfile";
import { normaliseVuln, readBatchAnswers, type NormalisedVuln } from "@/pipeline/process/osv";

async function main() {
  const file = process.argv[2] ?? "tests/fixtures/lockfiles/nodejs-goof.v2.json";
  const deps = parseLockfile(readFileSync(file, "utf8"));

  const batch = await queryBatch(deps);
  const idsByPackage = readBatchAnswers(deps, batch.map((r) => JSON.parse(r.text)));
  const ids = [...new Set([...idsByPackage.values()].flat().map((v) => v.id))];

  const details = new Map<string, NormalisedVuln>();
  for (let i = 0; i < ids.length; i += 10) {
    const part = await Promise.all(ids.slice(i, i + 10).map((id) => fetchVuln(id)));
    for (const r of part) if (r.httpStatus === 200) details.set(JSON.parse(r.text).id, normaliseVuln(JSON.parse(r.text)));
  }
  const vulnsByPackage = new Map([...idsByPackage].map(([k, v]) => [k, v.map((x) => details.get(x.id)!).filter(Boolean)]));

  const kev = readKev(JSON.parse((await fetchKevCatalog()).text));
  const cves = [...details.values()].map((v) => v.cveId).filter((c): c is string => !!c);
  const epss = readEpss((await fetchEpss(cves)).map((r) => JSON.parse(r.text)));

  const findings = buildFindings(deps, vulnsByPackage, kev, epss);
  console.log(`${file}\n${deps.length} package versions → ${findings.length} findings (${findings.filter((f) => f.isDev).length} dev-only), ${ids.length} distinct flaws, ${findings.filter((f) => f.inKev).length} actively exploited\n`);
  console.table(
    findings.slice(0, 10).map((f, i) => ({ rank: i + 1, finding: `${f.package}@${f.version}${f.isDev ? " (dev)" : ""}`, why: f.rankReason, fix: f.fixHint })),
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
