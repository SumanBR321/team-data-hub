import { teamOf, type AppUser, type Role } from "@/lib/identity";

// WHAT each role may do (R-08, D-44) — the permission matrix of architecture.md §2.6 as one function.
// WHICH ROWS a user can touch is decided separately by row-level security in the database (D-23).
// Every route asks can(); the role-separation tests check this file rule by rule.

export type Action =
  | "finding.assign" // give a finding an owner
  | "finding.fix_pushed" // "Fix pushed — re-check now"
  | "finding.close" // manual close — nobody, ever (D-24)
  | "repo.add"
  | "repo.remove"
  | "repo.scan" // manual refresh
  | "user.view_emails"
  | "user.invite"
  | "user.change" // role, team, deactivate (D-41)
  | "org.create"
  | "team.create"
  | "activity.view"
  | "stats.team"
  | "stats.org";

export type Target = {
  teamId?: number | null; // the team that owns the thing being acted on
  assigneeId?: number | null; // for fix_pushed: who the finding is assigned to
  inviteRole?: Role; // for user.invite: the role being given
};

export function can(user: AppUser, action: Action, target: Target = {}): boolean {
  if (action === "finding.close") return false; // findings close only on evidence from a scan (D-24)
  if (user.role === "admin") return true; // Admin owns the whole application

  const ownTeam = target.teamId !== undefined && target.teamId !== null && target.teamId === teamOf(user);

  if (user.role === "manager") {
    switch (action) {
      case "finding.assign":
      case "finding.fix_pushed":
      case "repo.add":
      case "repo.remove":
      case "repo.scan":
      case "user.view_emails": // a Manager sees the emails of their own team (D-34)
      case "activity.view":
      case "stats.team":
        return ownTeam;
      case "user.invite":
        return ownTeam && target.inviteRole === "member"; // Managers invite Members only, into their own team
      default:
        return false; // user.change, org.create, team.create, stats.org
    }
  }

  // Member: only "Fix pushed" on findings assigned to them, in their own team
  if (action === "finding.fix_pushed") return ownTeam && target.assigneeId === user.id;
  return false;
}

// The last Admin can never be demoted or disabled — otherwise nobody could manage the app.
export function wouldRemoveLastAdmin(target: { role: Role; status: string }, change: { role?: Role; status?: string }, otherActiveAdmins: number): boolean {
  const losesAdmin = target.role === "admin" && ((change.role !== undefined && change.role !== "admin") || change.status === "disabled");
  return losesAdmin && otherActiveAdmins === 0;
}
