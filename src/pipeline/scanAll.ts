import { asSystem } from "@/lib/db";
import { log } from "@/lib/log";
import { scanRepo, type ScanResult } from "./scanRepo";

// The daily job (D-17, D-35): scan every repo, 5 at a time. One repo failing doesn't stop the others.
export async function scanAll(concurrency = 5): Promise<{ repoId: number; result: ScanResult }[]> {
  const repoIds: number[] = await asSystem("daily scan: list repos", async (tx) =>
    (await tx.query("SELECT id FROM repos ORDER BY id")).rows.map((r) => r.id),
  );
  const results: { repoId: number; result: ScanResult }[] = [];
  let next = 0;
  const worker = async () => {
    while (next < repoIds.length) {
      const repoId = repoIds[next++];
      results.push({ repoId, result: await scanRepo(repoId, "daily") });
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, repoIds.length) }, worker));
  log.info(
    { repos: repoIds.length, succeeded: results.filter((r) => r.result.status === "succeeded").length, failed: results.filter((r) => r.result.status === "failed").length },
    "daily scan finished",
  );
  return results;
}
