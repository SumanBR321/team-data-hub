import { apiRoute, jsonBody } from "@/lib/api";
import { TeamInput, createTeam, listTeams } from "@/services/org";

export const GET = apiRoute((user) => listTeams(user));
export const POST = apiRoute(async (user, req) => createTeam(user, TeamInput.parse(await jsonBody(req))), { status: 201 });
