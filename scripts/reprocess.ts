// Re-run processing for one repo from the raw answers already stored — no network (D-28).
// Use after fixing a parser/ranking bug. Run: npm run reprocess -- <repoId>
import { asSystem } from "@/lib/db";
import { scanRepo } from "@/pipeline/scanRepo";
import { storedSource } from "@/pipeline/source";

async function main() {
  const repoId = Number(process.argv[2]);
  if (!Number.isInteger(repoId)) throw new Error("usage: npm run reprocess -- <repoId>");
  const sha: string | undefined = await asSystem("reprocess: last commit", async (tx) =>
    (await tx.query("SELECT commit_sha FROM scan_runs WHERE repo_id = $1 AND status = 'succeeded' ORDER BY started_at DESC LIMIT 1", [repoId])).rows[0]?.commit_sha,
  );
  if (!sha) throw new Error(`repo ${repoId} has no successful scan to replay`);
  const result = await scanRepo(repoId, "manual", null, () => storedSource(sha));
  console.log(result.status === "succeeded" ? `reprocessed commit ${sha}: ${result.findings} findings, ${result.plan.open.length} opened, ${result.plan.close.length} closed` : `failed: ${result.error}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
