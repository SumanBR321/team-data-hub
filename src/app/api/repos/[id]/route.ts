import { apiRoute, idParam } from "@/lib/api";
import { removeRepo } from "@/services/repos";

// DELETE /api/repos/:id — Manager (own team) / Admin; findings for this team go with it
export const DELETE = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  apiRoute(async (user) => removeRepo(user, await idParam(ctx.params)))(req);
