// The daily job: scan every repo and print one line per repo. Run: npm run scan:all
import { asSystem } from "@/lib/db";
import { scanAll } from "@/pipeline/scanAll";

async function main() {
  const results = await scanAll();
  const names = await asSystem("names", async (tx) => new Map((await tx.query("SELECT id, owner || '/' || name AS n FROM repos")).rows.map((r) => [r.id, r.n])));
  console.table(
    results.map(({ repoId, result: r }) => ({
      repo: names.get(repoId),
      status: r.status,
      findings: r.status === "succeeded" ? r.findings : "",
      opened: r.status === "succeeded" ? r.plan.open.length : "",
      closed: r.status === "succeeded" ? r.plan.close.length : "",
      error: r.status === "failed" ? r.error : "",
      seconds: (Object.values(r.timingsMs).reduce((a, b) => a + b, 0) / 1000).toFixed(1),
    })),
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
