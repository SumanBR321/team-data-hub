import { z } from "zod";
import { asUser } from "@/lib/db";
import type { AppUser } from "@/lib/identity";
import { badRequest, conflict, deny, logActivity, notFound } from "./errors";
import { can, wouldRemoveLastAdmin } from "./permissions";

// Users page (docs/ui-spec.md P8): list, invite, change role / team / status (D-18, D-22, D-25, D-34, D-41).

export const InviteInput = z.object({
  email: z.email().max(254),
  name: z.string().trim().min(1).max(100),
  role: z.enum(["admin", "manager", "member"]),
  teamId: z.number().int().positive().nullable().optional(),
});
export const ChangeInput = z
  .object({
    role: z.enum(["admin", "manager", "member"]).optional(),
    teamId: z.number().int().positive().nullable().optional(),
    status: z.enum(["active", "disabled"]).optional(),
  })
  .refine((c) => c.role !== undefined || c.teamId !== undefined || c.status !== undefined, "Nothing to change");

// Emails are shown to the Admin (all) and a Manager (own team); everyone else sees names only (D-34).
export async function listUsers(user: AppUser, teamId?: number) {
  return asUser(user, async (tx) => {
    const rows = (await tx.query(
      `SELECT u.id, u.name, u.email, u.role, u.team_id, t.name AS team, u.status, u.last_login_at
       FROM users u LEFT JOIN teams t ON t.id = u.team_id
       WHERE ($1::int IS NULL OR u.team_id = $1) ORDER BY t.name NULLS FIRST, u.role, u.name`,
      [teamId ?? null],
    )).rows;
    return rows.map((u) => (can(user, "user.view_emails", { teamId: u.team_id }) ? u : { ...u, email: null }));
  });
}

export async function inviteUser(user: AppUser, input: z.infer<typeof InviteInput>) {
  const teamId = input.role === "admin" ? null : (input.teamId ?? null);
  if (input.role !== "admin" && !teamId) throw badRequest("Managers and Members need a team");
  return asUser(user, async (tx) => {
    if (!can(user, "user.invite", { teamId, inviteRole: input.role })) await deny(user, "user.invite", { type: "team", id: teamId ?? "none", teamId });
    const team = teamId ? (await tx.query("SELECT id, org_id FROM teams WHERE id = $1", [teamId])).rows[0] : null;
    if (teamId && !team) throw notFound("Team");
    const inserted = await tx.query(
      `INSERT INTO users (email, name, role, org_id, team_id, status, invited_by) VALUES ($1, $2, $3, $4, $5, 'invited', $6)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [input.email, input.name, input.role, team?.org_id ?? null, teamId, user.id],
    );
    if (!inserted.rows[0]) throw conflict("That email is already invited");
    const id: number = inserted.rows[0].id;
    // No invitation email is sent: the person simply signs in with Google (D-18). Email not logged (D-30).
    await logActivity(tx, user, "user.invited", { type: "user", id }, { orgId: team?.org_id ?? null, teamId }, { role: input.role });
    return { id };
  });
}

// Admin only. A move, a role change or deactivation unassigns the person's open findings and flags them
// "needs reassignment" for the team's Manager (D-25, D-41). The last active Admin can't be removed.
export async function changeUser(user: AppUser, id: number, change: z.infer<typeof ChangeInput>) {
  return asUser(user, async (tx) => {
    if (!can(user, "user.change")) await deny(user, "user.change", { type: "user", id });
    const target = (await tx.query("SELECT id, role, team_id, org_id, status FROM users WHERE id = $1 FOR UPDATE", [id])).rows[0];
    if (!target) throw notFound("User");
    const others = (await tx.query("SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND status <> 'disabled' AND id <> $1", [id])).rows[0].n;
    if (wouldRemoveLastAdmin(target, change, others)) throw conflict("The last Admin can't be demoted or disabled");

    const role = change.role ?? target.role;
    const teamId = role === "admin" ? null : change.teamId !== undefined ? change.teamId : target.team_id;
    if (role !== "admin" && !teamId) throw badRequest("Managers and Members need a team");
    const team = teamId ? (await tx.query("SELECT org_id FROM teams WHERE id = $1", [teamId])).rows[0] : null;
    if (teamId && !team) throw notFound("Team");
    const status = change.status === "disabled" ? "disabled" : change.status === "active" && target.status === "disabled" ? "active" : target.status;

    await tx.query("UPDATE users SET role = $2, team_id = $3, org_id = $4, status = $5 WHERE id = $1", [id, role, teamId, team?.org_id ?? null, status]);

    const unassign = role !== target.role || teamId !== target.team_id || status === "disabled";
    let unassigned = 0;
    if (unassign) {
      const moved = await tx.query(
        "UPDATE findings SET assignee_id = NULL, needs_reassignment = true WHERE assignee_id = $1 AND status = 'open' RETURNING id, repo_id",
        [id],
      );
      unassigned = moved.rowCount ?? 0;
      for (const f of moved.rows) {
        await logActivity(tx, user, "finding.unassigned_by_move", { type: "finding", id: f.id }, { orgId: target.org_id, teamId: target.team_id }, { previous_assignee_id: id });
      }
    }
    const action = status === "disabled" && target.status !== "disabled" ? "user.disabled" : teamId !== target.team_id ? "user.moved" : "user.role_changed";
    await logActivity(tx, user, action, { type: "user", id }, { orgId: team?.org_id ?? target.org_id, teamId: teamId ?? target.team_id }, {
      from: { role: target.role, team_id: target.team_id, status: target.status }, to: { role, team_id: teamId, status }, unassigned_findings: unassigned,
    });
    return { id, role, teamId, status, unassignedFindings: unassigned };
  });
}
