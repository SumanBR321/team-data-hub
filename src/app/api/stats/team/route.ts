import { z } from "zod";
import { apiRoute, query } from "@/lib/api";
import { teamStats } from "@/services/org";

const Query = z.object({ team_id: z.coerce.number().int().positive().optional() });

// GET /api/stats/team?team_id= — summary strip + team dashboard
export const GET = apiRoute((user, req) => teamStats(user, Query.parse(query(req)).team_id));
