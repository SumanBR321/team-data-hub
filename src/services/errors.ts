import { asSystem, type Tx } from "@/lib/db";
import type { AppUser } from "@/lib/identity";
import { log } from "@/lib/log";

// Errors a service can raise; the API layer turns each into its HTTP status with a short message.
export class HttpError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 429,
    message: string,
  ) {
    super(message);
  }
}
export const badRequest = (m: string) => new HttpError(400, m);
export const notFound = (what: string) => new HttpError(404, `${what} not found`); // also used when RLS hides a row
export const conflict = (m: string) => new HttpError(409, m);

// Refuse an action and leave a trace: who tried what (activity log + stdout), so misuse is visible (D-26).
// The record is written in its OWN transaction: the caller's transaction is about to be rolled back by
// the thrown error, and the denial must survive that.
export async function deny(user: AppUser, action: string, entity: { type: string; id: number | string; teamId?: number | null }): Promise<never> {
  await asSystem("record permission denied", (tx) =>
    tx.query(
      "INSERT INTO activity_log (actor_id, action, entity_type, entity_id, org_id, team_id, details) VALUES ($1, 'permission.denied', $2, $3, $4, $5, $6)",
      [user.id, entity.type, String(entity.id), user.orgId, entity.teamId ?? user.teamId, JSON.stringify({ attempted: action, role: user.role })],
    ),
  );
  log.warn({ user_id: user.id, role: user.role, attempted: action, entity_type: entity.type }, "permission.denied");
  throw new HttpError(403, "You don't have permission to do that");
}

// One activity entry for something a person did (D-26).
export async function logActivity(
  tx: Tx,
  user: AppUser,
  action: string,
  entity: { type: string; id: number | string },
  scope: { orgId: number | null; teamId: number | null },
  details: object = {},
): Promise<void> {
  await tx.query(
    "INSERT INTO activity_log (actor_id, action, entity_type, entity_id, org_id, team_id, details) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    [user.id, action, entity.type, String(entity.id), scope.orgId, scope.teamId, JSON.stringify(details)],
  );
}
