import { apiRoute } from "@/lib/api";
import { orgStats } from "@/services/org";

// GET /api/stats/org — Admin only: open findings by team, scan health
export const GET = apiRoute((user) => orgStats(user));
