// The daily job's clock for the local Docker setup (D-35, D-49): sleep until 02:00 IST, scan every repo,
// repeat. In a cloud this would be the provider's scheduler running `npm run scan:all` instead.
import { log } from "@/lib/log";
import { scanAll } from "@/pipeline/scanAll";

const IST_OFFSET_MS = 5.5 * 3_600_000; // India Standard Time = UTC + 5:30, no daylight saving

// Milliseconds from `now` until the next 02:00 in India.
export function msUntilNext2amIst(now: Date = new Date()): number {
  const ist = new Date(now.getTime() + IST_OFFSET_MS); // the clock reading in India, held in UTC fields
  const next = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 2, 0, 0));
  if (next.getTime() <= ist.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  return next.getTime() - ist.getTime();
}

async function loop() {
  for (;;) {
    const wait = msUntilNext2amIst();
    log.info({ next_run_in_minutes: Math.round(wait / 60_000) }, "scheduler waiting for 02:00 IST");
    await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      await scanAll();
    } catch (err) {
      log.error({ error: (err as Error).message }, "daily scan crashed"); // keep the scheduler alive
    }
  }
}

if (process.argv[1]?.includes("scheduler")) loop();
