import { after } from "next/server";
import { apiRoute, jsonBody } from "@/lib/api";
import { log } from "@/lib/log";
import { scanRepo } from "@/pipeline/scanRepo";
import { AddRepoInput, addRepo, listRepos } from "@/services/repos";

// GET /api/repos — repos the user can see, with last scan status
export const GET = apiRoute((user) => listRepos(user));

// POST /api/repos {url, teamId?} — add a repo; its first scan runs after the response is sent
export const POST = apiRoute(
  async (user, req) => {
    const repo = await addRepo(user, AddRepoInput.parse(await jsonBody(req)));
    after(() => scanRepo(repo.id, "daily", user.id).catch((err) => log.error({ repo_id: repo.id, error: err.message }, "first scan failed")));
    return { ...repo, scan: "started" };
  },
  { status: 201 },
);
