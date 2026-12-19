import { asSystem } from "@/lib/db";
import type { AppUser, Role } from "@/lib/identity";
import { log } from "@/lib/log";

// Who may sign in, and who is signed in (architecture.md §1.4, §2.5; D-18, D-27, D-41, D-46).
// Google only proves WHO someone is (a verified email). WHAT they may do comes from our users table.
// No Auth.js import here, so every rule is testable without a browser or Google.

export type SignInRow = { id: number; status: "invited" | "active" | "disabled" };
export type SignInDecision = "allow" | "not_invited" | "disabled" | "email_not_verified";

// The whole sign-in rule in one pure function.
export function decideSignIn(row: SignInRow | null, emailVerified: boolean): SignInDecision {
  if (!emailVerified) return "email_not_verified"; // never trust an unverified address
  if (!row) return "not_invited";
  if (row.status === "disabled") return "disabled";
  return "allow";
}

// Runs before anyone is signed in, so row-level security has no identity to filter by:
// this one lookup uses the system account (D-46), and only by exact email.
export async function findUserForSignIn(email: string): Promise<SignInRow | null> {
  return asSystem("sign-in lookup", async (tx) => {
    const { rows } = await tx.query("SELECT id, status FROM users WHERE email = $1", [email]);
    return rows[0] ?? null;
  });
}

// After an allowed sign-in: an invited user becomes active (first login is logged); everyone gets last_login_at.
export async function recordSignIn(userId: number): Promise<void> {
  await asSystem("record sign-in", async (tx) => {
    // Read the current status first (row locked), then update — two plain statements, easy to follow.
    const before = (await tx.query("SELECT status, org_id, team_id FROM users WHERE id = $1 FOR UPDATE", [userId])).rows[0];
    if (!before) return;
    await tx.query("UPDATE users SET last_login_at = now(), status = 'active' WHERE id = $1", [userId]);
    if (before.status === "invited") {
      await tx.query(
        "INSERT INTO activity_log (actor_id, action, entity_type, entity_id, org_id, team_id) VALUES ($1, 'auth.first_login', 'user', $2, $3, $4)",
        [userId, String(userId), before.org_id, before.team_id],
      );
    }
  });
}

// Logged to stdout only — a denied sign-in creates NO database row. No email in the log (D-30).
export function logDenied(decision: Exclude<SignInDecision, "allow">): void {
  log.warn({ reason: decision }, "auth.denied");
}

export type SessionUser = AppUser & { name: string | null; email: string };

// Every request re-reads the user from the database (D-27): a role change or a disabled account
// takes effect immediately, not when the cookie expires.
export async function loadSessionUser(userId: number): Promise<SessionUser | null> {
  return asSystem("load session user", async (tx) => {
    const { rows } = await tx.query("SELECT id, name, email, role, org_id, team_id, status FROM users WHERE id = $1", [userId]);
    const u = rows[0];
    if (!u || u.status === "disabled") return null;
    return { id: u.id, name: u.name, email: u.email, role: u.role as Role, orgId: u.org_id, teamId: u.team_id };
  });
}
