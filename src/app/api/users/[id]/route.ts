import { apiRoute, idParam, jsonBody } from "@/lib/api";
import { ChangeInput, changeUser } from "@/services/users";

// PATCH /api/users/:id {role?, teamId?, status?} — Admin only; open findings → needs reassignment (D-25, D-41)
export const PATCH = (req: Request, ctx: { params: Promise<{ id: string }> }) =>
  apiRoute(async (user) => changeUser(user, await idParam(ctx.params), ChangeInput.parse(await jsonBody(req))))(req);
