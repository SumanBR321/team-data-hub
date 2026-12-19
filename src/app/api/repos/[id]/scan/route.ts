import { apiRoute, idParam } from "@/lib/api";
import { refreshRepo } from "@/services/repos";

// POST /api/repos/:id/scan — manual refresh; 429 if scanned less than a minute ago (E11)
export const POST = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  apiRoute(async (user) => refreshRepo(user, await idParam(ctx.params)))(req);
