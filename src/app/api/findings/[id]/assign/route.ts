import { z } from "zod";
import { apiRoute, idParam, jsonBody } from "@/lib/api";
import { assignFinding } from "@/services/findings";

const Body = z.object({ userId: z.number().int().positive() });

// POST /api/findings/:id/assign {userId} — Manager (own team) / Admin
export const POST = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  apiRoute(async (user) => assignFinding(user, await idParam(ctx.params), Body.parse(await jsonBody(req)).userId))(req);
