import { apiRoute, jsonBody } from "@/lib/api";
import { NameInput, createOrg, listOrgs } from "@/services/org";

export const GET = apiRoute((user) => listOrgs(user));
export const POST = apiRoute(async (user, req) => createOrg(user, NameInput.parse(await jsonBody(req))), { status: 201 });
