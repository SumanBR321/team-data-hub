import { z } from "zod";
import { apiRoute, jsonBody, query } from "@/lib/api";
import { InviteInput, inviteUser, listUsers } from "@/services/users";

const Query = z.object({ team_id: z.coerce.number().int().positive().optional() });

// GET /api/users?team_id= — emails only for Admin / own-team Manager (D-34)
export const GET = apiRoute((user, req) => listUsers(user, Query.parse(query(req)).team_id));

// POST /api/users {email, name, role, teamId} — invite (no email is sent; they just sign in with Google)
export const POST = apiRoute(async (user, req) => inviteUser(user, InviteInput.parse(await jsonBody(req))), { status: 201 });
