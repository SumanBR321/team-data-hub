import { apiRoute, idParam } from "@/lib/api";
import { fixPushed } from "@/services/findings";

// POST /api/findings/:id/fix-pushed — re-scans the repo; answers closed / still_vulnerable / not_merged / failed
export const POST = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  apiRoute(async (user) => fixPushed(user, await idParam(ctx.params)))(req);
