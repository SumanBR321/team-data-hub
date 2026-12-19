// Captures the PINNED data snapshot the evaluation runs on (architecture.md §2.11 rule 2), so the
// evaluation is repeatable offline and in CI. Built from the raw answers our live scans already stored
// (same commits as tests/fixtures/lockfiles), plus a live check for the upgrade versions used in E4/E13.
// Run once: npm run eval:snapshot   →   tests/fixtures/eval/snapshot.json
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { asSystem } from "@/lib/db";
import { batchRequests, fetchVuln, queryBatch } from "@/pipeline/collect/osv";
import { parseLockfile, type Dependency } from "@/pipeline/process/lockfile";
import { latestRaw } from "@/pipeline/store/raw";

const LOCKFILES = ["nodejs-goof.v2.json", "nodegoat.v2.json"];
const EXTRA: Dependency[] = [
  { name: "jquery", version: "3.5.0", isDev: false }, // upgrade target in E4
  { name: "lodash", version: "4.17.19", isDev: false }, // partial-upgrade target in E13 (not already in goof)
];

type Vuln = { id: string; aliases?: string[]; summary?: string; modified: string; withdrawn?: string; database_specific?: { severity?: string }; affected?: unknown[] };

async function stored(provider: "osv" | "kev" | "epss", key: string): Promise<unknown> {
  const raw = await asSystem("eval snapshot", (tx) => latestRaw(tx, provider, key));
  if (!raw) throw new Error(`no stored answer for ${key} — run npm run scan:all first`);
  return raw.body;
}

async function main() {
  const osv: Record<string, string[]> = {};
  for (const file of LOCKFILES) {
    const deps = parseLockfile(readFileSync(`tests/fixtures/lockfiles/${file}`, "utf8"));
    const answers = await Promise.all(batchRequests(deps).map((r) => stored("osv", r.key)));
    const results = answers.flatMap((a) => (a as { results: { vulns?: { id: string }[] }[] }).results);
    deps.forEach((d, i) => {
      if (results[i]?.vulns?.length) osv[`${d.name}@${d.version}`] = results[i].vulns!.map((v) => v.id);
    });
  }
  // Live answer for versions that only appear after an upgrade (recorded with the snapshot date).
  const extra = JSON.parse((await queryBatch(EXTRA))[0].text).results as { vulns?: { id: string }[] }[];
  EXTRA.forEach((d, i) => {
    if (extra[i]?.vulns?.length) osv[`${d.name}@${d.version}`] = extra[i].vulns!.map((v) => v.id);
  });

  const vulns: Record<string, Vuln> = {};
  for (const id of new Set(Object.values(osv).flat())) {
    let v: Vuln;
    try {
      v = (await stored("osv", `osv:vuln:${id}`)) as Vuln;
    } catch {
      v = JSON.parse((await fetchVuln(id)).text);
    }
    // Keep only what the pipeline reads — keeps the snapshot small and readable.
    vulns[id] = { id: v.id, aliases: v.aliases, summary: v.summary, modified: v.modified, withdrawn: v.withdrawn, database_specific: { severity: v.database_specific?.severity }, affected: v.affected };
  }

  const cves = [...new Set(Object.values(vulns).flatMap((v) => (v.aliases ?? []).filter((a) => a.startsWith("CVE-"))))];
  const kevAll = (await stored("kev", "kev:catalog")) as { catalogVersion: string; vulnerabilities: { cveID: string; dateAdded: string }[] };
  const kev = kevAll.vulnerabilities.filter((k) => cves.includes(k.cveID)).map((k) => ({ cveID: k.cveID, dateAdded: k.dateAdded }));
  // EPSS answers were stored per scan (each with its own CVE list), so read them all and keep ours.
  const epssRows: { body: { data?: { cve: string }[] } }[] = await asSystem("eval snapshot epss", async (tx) =>
    (await tx.query("SELECT body FROM raw_responses WHERE provider = 'epss' AND http_status = 200 ORDER BY fetched_at")).rows,
  );
  const epssByCve = new Map<string, unknown>();
  for (const row of epssRows) for (const d of row.body.data ?? []) if (cves.includes(d.cve)) epssByCve.set(d.cve, d);
  const epssData = [...epssByCve.values()];

  mkdirSync("tests/fixtures/eval", { recursive: true });
  writeFileSync(
    "tests/fixtures/eval/snapshot.json",
    JSON.stringify({ capturedAt: new Date().toISOString(), kevCatalogVersion: kevAll.catalogVersion, lockfiles: LOCKFILES, osv, vulns, kev: { vulnerabilities: kev }, epss: { data: epssData } }, null, 1),
  );
  console.log(`snapshot: ${Object.keys(osv).length} vulnerable package versions, ${Object.keys(vulns).length} flaws, ${kev.length} KEV, ${epssData.length} EPSS scores`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
