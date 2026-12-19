import { z } from "zod";
import { asUser } from "@/lib/db";
import type { AppUser } from "@/lib/identity";
import { teamOf } from "@/lib/identity";
import { InvalidRepoUrl, parseRepoUrl } from "@/pipeline/collect/github";
import { scanRepo } from "@/pipeline/scanRepo";
import { badRequest, conflict, deny, logActivity, notFound } from "./errors";
import { can } from "./permissions";

// Repos page (docs/ui-spec.md P5): list with last scan, add (URL validated), remove, manual refresh.

export const AddRepoInput = z.object({
  url: z.string().trim().max(300),
  teamId: z.number().int().positive().optional(), // Admin chooses; a Manager always adds to their own team
});

export async function listRepos(user: AppUser) {
  return asUser(user, async (tx) =>
    (await tx.query(
      `SELECT r.id, r.owner, r.name, r.team_id, t.name AS team,
              s.status AS last_scan_status, s.started_at AS last_scan_at, s.error AS last_scan_error,
              (SELECT sum(value::int) FROM jsonb_each_text(s.timings_ms)) AS last_scan_ms,
              (SELECT count(*)::int FROM findings f WHERE f.repo_id = r.id AND f.status = 'open') AS open_findings
       FROM repos r JOIN teams t ON t.id = r.team_id
       LEFT JOIN LATERAL (SELECT * FROM scan_runs WHERE repo_id = r.id ORDER BY started_at DESC LIMIT 1) s ON true
       ORDER BY t.name, r.owner, r.name`,
    )).rows,
  );
}

// Adds a repo; returns its id. The first scan is started by the caller after the response (it can take ~25 s).
export async function addRepo(user: AppUser, input: z.infer<typeof AddRepoInput>): Promise<{ id: number }> {
  let ref;
  try {
    ref = parseRepoUrl(input.url); // only https://github.com/<owner>/<repo> — nothing else is ever fetched (E7)
  } catch (err) {
    if (err instanceof InvalidRepoUrl) throw badRequest(err.message);
    throw err;
  }
  const teamId = user.role === "admin" ? input.teamId : teamOf(user);
  if (!teamId) throw badRequest("Choose a team for this repo");
  return asUser(user, async (tx) => {
    if (!can(user, "repo.add", { teamId })) await deny(user, "repo.add", { type: "team", id: teamId, teamId });
    const team = (await tx.query("SELECT id, org_id FROM teams WHERE id = $1", [teamId])).rows[0];
    if (!team) throw notFound("Team");
    const inserted = await tx.query(
      "INSERT INTO repos (team_id, owner, name, added_by) VALUES ($1, $2, $3, $4) ON CONFLICT (team_id, owner, name) DO NOTHING RETURNING id",
      [teamId, ref.owner, ref.name, user.id],
    );
    if (!inserted.rows[0]) throw conflict("This team already watches that repo");
    const id: number = inserted.rows[0].id;
    await logActivity(tx, user, "repo.added", { type: "repo", id }, { orgId: team.org_id, teamId }, { repo: `${ref.owner}/${ref.name}` });
    return { id };
  });
}

// Removes a repo and (ON DELETE CASCADE) its findings for this team; shared raw data stays.
export async function removeRepo(user: AppUser, id: number) {
  return asUser(user, async (tx) => {
    const repo = (await tx.query("SELECT r.id, r.owner, r.name, r.team_id, t.org_id FROM repos r JOIN teams t ON t.id = r.team_id WHERE r.id = $1", [id])).rows[0];
    if (!repo) throw notFound("Repo");
    if (!can(user, "repo.remove", { teamId: repo.team_id })) await deny(user, "repo.remove", { type: "repo", id, teamId: repo.team_id });
    await logActivity(tx, user, "repo.removed", { type: "repo", id }, { orgId: repo.org_id, teamId: repo.team_id }, { repo: `${repo.owner}/${repo.name}` });
    await tx.query("DELETE FROM repos WHERE id = $1", [id]);
    return { id };
  });
}

// Manual refresh (rate-limited inside scanRepo: RateLimited → 429).
export async function refreshRepo(user: AppUser, id: number) {
  const teamId = await asUser(user, async (tx) => {
    const repo = (await tx.query("SELECT team_id FROM repos WHERE id = $1", [id])).rows[0];
    if (!repo) throw notFound("Repo");
    if (!can(user, "repo.scan", { teamId: repo.team_id })) await deny(user, "repo.scan", { type: "repo", id, teamId: repo.team_id });
    return repo.team_id as number;
  });
  const result = await scanRepo(id, "manual", user.id);
  return { teamId, ...result };
}
