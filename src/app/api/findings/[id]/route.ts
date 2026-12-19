import { apiRoute, idParam } from "@/lib/api";
import { getFinding } from "@/services/findings";

// GET /api/findings/:id — flaws + timeline; another team's id answers 404 (E8)
export const GET = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  apiRoute(async (user) => getFinding(user, await idParam(ctx.params)))(req);
