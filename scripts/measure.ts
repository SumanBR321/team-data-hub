// B-02 measurement (docs/bonus.md): scan time of one real repo with the OSV detail cache off, then on.
// Live network, real database. Run: npm run measure -- [runs per mode, default 3]
import { asSystem } from "@/lib/db";
import { scanRepo } from "@/pipeline/scanRepo";

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function main() {
  const runs = Number(process.argv[2] ?? 3);
  const repoId: number = await asSystem("measure", async (tx) => (await tx.query("SELECT id FROM repos WHERE owner = 'snyk-labs' AND name = 'nodejs-goof' LIMIT 1")).rows[0].id);
  const results: Record<string, { total: number; details: number }[]> = { off: [], on: [] };
  for (const mode of ["off", "on"] as const) {
    process.env.OSV_DETAIL_CACHE = mode;
    for (let i = 0; i < runs; i++) {
      const r = await scanRepo(repoId, "daily");
      if (r.status !== "succeeded") throw new Error(`scan failed: ${r.error}`);
      const t = r.timingsMs;
      results[mode].push({ total: Object.values(t).reduce((a, b) => a + b, 0), details: t.osv_details });
      console.log(`cache ${mode} run ${i + 1}: total ${(results[mode].at(-1)!.total / 1000).toFixed(1)} s, OSV details ${(t.osv_details / 1000).toFixed(1)} s`);
    }
  }
  const summary = (["off", "on"] as const).map((m) => ({
    cache: m,
    median_total_s: (median(results[m].map((r) => r.total)) / 1000).toFixed(1),
    median_osv_details_s: (median(results[m].map((r) => r.details)) / 1000).toFixed(1),
  }));
  console.table(summary);
  // The operations query from architecture.md §3.1, over the last 7 days of successful scans.
  const p = await asSystem("measure", async (tx) => (await tx.query(
    `SELECT count(*)::int AS scans,
            round((percentile_cont(0.5)  WITHIN GROUP (ORDER BY t))::numeric / 1000, 1) AS p50_s,
            round((percentile_cont(0.95) WITHIN GROUP (ORDER BY t))::numeric / 1000, 1) AS p95_s
     FROM (SELECT (SELECT sum(value::int) FROM jsonb_each_text(timings_ms)) AS t FROM scan_runs
           WHERE status = 'succeeded' AND started_at > now() - interval '7 days' AND trigger = 'daily') s`)).rows[0]);
  console.log("all successful daily scans, last 7 days:", p);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
