import { apiRoute, query } from "@/lib/api";
import { ActivityQuery, listActivity } from "@/services/org";

// GET /api/activity?action=&page= — Manager (own team) / Admin (all)
export const GET = apiRoute((user, req) => listActivity(user, ActivityQuery.parse(query(req))));
