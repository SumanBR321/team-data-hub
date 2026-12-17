import { pingDb } from "@/lib/db";
import { getHealth } from "@/lib/health";
import { log } from "@/lib/log";

// GET /api/health — used by the cloud health probe, uptime alerts and us.
// 200 when the app and database are fine; 503 ("service unavailable") when the database is down,
// so the cloud knows this instance can't serve real requests.
export async function GET() {
  const health = getHealth(await pingDb());
  const status = health.status === "ok" ? 200 : 503;
  log[status === 200 ? "info" : "error"]({ route: "/api/health", status, database: health.database }, "health check");
  return Response.json(health, { status });
}
