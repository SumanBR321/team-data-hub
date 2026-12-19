import { z } from "zod";
import { asUser } from "@/lib/db";
import type { AppUser } from "@/lib/identity";
import { conflict, deny, logActivity, notFound } from "./errors";
import { can } from "./permissions";

// Organisations & teams (Admin creates; everyone sees their own via row-level security),
// dashboards (stats) and the activity log (docs/ui-spec.md P6, P7, P8, P9).

export const NameInput = z.object({ name: z.string().trim().min(1).max(100) });
export const TeamInput = NameInput.extend({ orgId: z.number().int().positive() });

export async function listOrgs(user: AppUser) {
  return asUser(user, async (tx) => (await tx.query("SELECT id, name FROM organisations ORDER BY name")).rows);
}
export async function listTeams(user: AppUser) {
  return asUser(user, async (tx) => (await tx.query("SELECT t.id, t.name, t.org_id, o.name AS org FROM teams t JOIN organisations o ON o.id = t.org_id ORDER BY o.name, t.name")).rows);
}

export async function createOrg(user: AppUser, input: z.infer<typeof NameInput>) {
  return asUser(user, async (tx) => {
    if (!can(user, "org.create")) await deny(user, "org.create", { type: "organisation", id: "new" });
    const row = (await tx.query("INSERT INTO organisations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING RETURNING id", [input.name])).rows[0];
    if (!row) throw conflict("An organisation with that name exists");
    await logActivity(tx, user, "org.created", { type: "organisation", id: row.id }, { orgId: row.id, teamId: null }, { name: input.name });
    return { id: row.id as number };
  });
}

export async function createTeam(user: AppUser, input: z.infer<typeof TeamInput>) {
  return asUser(user, async (tx) => {
    if (!can(user, "team.create")) await deny(user, "team.create", { type: "team", id: "new" });
    if (!(await tx.query("SELECT 1 FROM organisations WHERE id = $1", [input.orgId])).rowCount) throw notFound("Organisation");
    const row = (await tx.query("INSERT INTO teams (org_id, name) VALUES ($1, $2) ON CONFLICT (org_id, name) DO NOTHING RETURNING id", [input.orgId, input.name])).rows[0];
    if (!row) throw conflict("That organisation already has a team with that name");
    await logActivity(tx, user, "team.created", { type: "team", id: row.id }, { orgId: input.orgId, teamId: row.id }, { name: input.name });
    return { id: row.id as number };
  });
}

// Summary strip + team dashboard (P3, P6). RLS scopes it; an Admin may pick a team.
export async function teamStats(user: AppUser, teamId?: number) {
  return asUser(user, async (tx) => {
    const scope = teamId ?? user.teamId;
    if (!can(user, "stats.team", { teamId: scope })) {
      // Members see only the summary strip numbers for their own team, never the dashboard
      if (user.role !== "member") await deny(user, "stats.team", { type: "team", id: scope ?? "none", teamId: scope });
    }
    const args = [teamId ?? null, user.id];
    const inScope = "($1::int IS NULL OR r.team_id = $1)";
    const summary = (await tx.query(
      `SELECT count(*) FILTER (WHERE f.status = 'open')::int AS open,
              count(*) FILTER (WHERE f.status = 'open' AND f.in_kev)::int AS exploited,
              count(*) FILTER (WHERE f.status = 'open' AND f.needs_reassignment)::int AS needs_reassignment,
              count(*) FILTER (WHERE f.status = 'open' AND f.assignee_id = $2)::int AS mine,
              count(*) FILTER (WHERE f.status = 'closed' AND f.closed_at > date_trunc('month', now()))::int AS closed_this_month,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM f.closed_at - f.opened_at) / 86400)
                FILTER (WHERE f.status = 'closed') AS median_days_to_close
       FROM findings f JOIN repos r ON r.id = f.repo_id WHERE ${inScope}`,
      args,
    )).rows[0];
    const bySeverity = (await tx.query(
      `SELECT f.max_severity_rank AS severity_rank, count(*)::int AS open, count(*) FILTER (WHERE f.in_kev)::int AS exploited
       FROM findings f JOIN repos r ON r.id = f.repo_id WHERE f.status = 'open' AND ${inScope}
       GROUP BY f.max_severity_rank ORDER BY f.max_severity_rank DESC`,
      [teamId ?? null],
    )).rows;
    const weekly = (await tx.query(
      `SELECT to_char(w, 'YYYY-MM-DD') AS week,
              (SELECT count(*)::int FROM findings f JOIN repos r ON r.id = f.repo_id WHERE ${inScope} AND f.opened_at >= w AND f.opened_at < w + interval '7 days') AS opened,
              (SELECT count(*)::int FROM findings f JOIN repos r ON r.id = f.repo_id WHERE ${inScope} AND f.closed_at >= w AND f.closed_at < w + interval '7 days') AS closed
       FROM generate_series(date_trunc('week', now()) - interval '5 weeks', date_trunc('week', now()), interval '7 days') AS w ORDER BY w`,
      [teamId ?? null],
    )).rows;
    const scansFailed24h = (await tx.query(
      `SELECT count(*)::int AS n FROM scan_runs s JOIN repos r ON r.id = s.repo_id WHERE s.status = 'failed' AND s.started_at > now() - interval '24 hours' AND ${inScope}`,
      [teamId ?? null],
    )).rows[0].n;
    return { summary, bySeverity, weekly, scansFailed24h };
  });
}

// Org summary for the Admin (P7) — the join + aggregate query of R-13.
export async function orgStats(user: AppUser) {
  return asUser(user, async (tx) => {
    if (!can(user, "stats.org")) await deny(user, "stats.org", { type: "organisation", id: "all" });
    const byTeam = (await tx.query(
      `SELECT o.name AS org, t.id AS team_id, t.name AS team,
              count(f.id) FILTER (WHERE f.status = 'open')::int AS open,
              count(f.id) FILTER (WHERE f.status = 'open' AND f.in_kev)::int AS exploited
       FROM organisations o JOIN teams t ON t.org_id = o.id LEFT JOIN repos r ON r.team_id = t.id LEFT JOIN findings f ON f.repo_id = r.id
       GROUP BY o.name, t.id, t.name ORDER BY o.name, open DESC`,
    )).rows;
    const scanHealth = (await tx.query(
      `SELECT o.name AS org,
              count(*) FILTER (WHERE s.status = 'succeeded')::int AS succeeded_24h,
              count(*) FILTER (WHERE s.status = 'failed')::int AS failed_24h,
              percentile_cont(0.95) WITHIN GROUP (ORDER BY (SELECT sum(value::int) FROM jsonb_each_text(s.timings_ms))) AS p95_scan_ms
       FROM scan_runs s JOIN repos r ON r.id = s.repo_id JOIN teams t ON t.id = r.team_id JOIN organisations o ON o.id = t.org_id
       WHERE s.started_at > now() - interval '24 hours' GROUP BY o.name ORDER BY o.name`,
    )).rows;
    return { byTeam, scanHealth };
  });
}

export const ActivityQuery = z.object({
  action: z.string().regex(/^[a-z_.]+$/).max(50).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

// Activity log (P9): Manager sees own team, Admin all (RLS on activity_log); 50 per page.
export async function listActivity(user: AppUser, q: z.infer<typeof ActivityQuery>) {
  return asUser(user, async (tx) => {
    if (!can(user, "activity.view", { teamId: user.teamId })) await deny(user, "activity.view", { type: "activity", id: "list" });
    return (await tx.query(
      `SELECT a.id, a.at, a.action, a.entity_type, a.entity_id, a.details, coalesce(u.name, 'System') AS actor, t.name AS team
       FROM activity_log a LEFT JOIN users u ON u.id = a.actor_id LEFT JOIN teams t ON t.id = a.team_id
       WHERE ($1::text IS NULL OR a.action = $1) ORDER BY a.at DESC, a.id DESC LIMIT 50 OFFSET $2`,
      [q.action ?? null, (q.page - 1) * 50],
    )).rows;
  });
}
