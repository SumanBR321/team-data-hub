import { getHealth } from "@/lib/health";
import { log } from "@/lib/log";

// GET /api/health — used by the cloud health probe and by us to check the app is up.
export async function GET() {
  const health = getHealth();
  log.info({ route: "/api/health", status: 200 }, "health check");
  return Response.json(health);
}
