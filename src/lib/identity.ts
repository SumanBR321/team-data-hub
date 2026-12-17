// Who is making a request. Loaded from the users table on every request (D-27).
export type Role = "admin" | "manager" | "member";

export type AppUser = {
  id: number;
  role: Role;
  orgId: number | null; // null for Admins (they own the whole app, D-33)
  teamId: number | null; // null for Admins
};

// The ONLY place that answers "which team is this user in?" (D-45).
// Today a user has one team. If Part B asks for several, this function and its callers'
// expectations change here, instead of in every query that reads users.team_id.
export function teamOf(user: AppUser): number | null {
  return user.teamId;
}
