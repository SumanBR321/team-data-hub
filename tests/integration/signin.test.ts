import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asSystem } from "@/lib/db";
import { decideSignIn, findUserForSignIn, loadSessionUser, recordSignIn } from "@/lib/signin";

// Step 3.9 — who may sign in (eval case E10) and how the signed-in user is loaded (D-27, D-41).

describe("decideSignIn — the sign-in rule", () => {
  it.each([
    [{ id: 1, status: "active" as const }, true, "allow"],
    [{ id: 1, status: "invited" as const }, true, "allow"], // first sign-in of an invited person
    [null, true, "not_invited"], // E10: a Google account nobody invited
    [{ id: 1, status: "disabled" as const }, true, "disabled"], // D-41: access removed by the Admin
    [{ id: 1, status: "active" as const }, false, "email_not_verified"], // never trust an unverified email
  ])("%o, verified=%s → %s", (row, verified, expected) => {
    expect(decideSignIn(row, verified)).toBe(expected);
  });
});

const INVITED = "signin-test-invited@example.com";
const DISABLED = "signin-test-disabled@example.com";

describe.skipIf(!process.env.DATABASE_URL_JOB)("sign-in against the database", () => {
  let invitedId: number;
  let disabledId: number;

  beforeAll(async () => {
    [invitedId, disabledId] = await asSystem("test", async (tx) => {
      const team = (await tx.query("SELECT id, org_id FROM teams WHERE name = 'Payments'")).rows[0];
      const add = async (email: string, status: string) =>
        (await tx.query("INSERT INTO users (email, name, role, org_id, team_id, status) VALUES ($1, 'Test', 'member', $2, $3, $4) RETURNING id", [
          email, team.org_id, team.id, status,
        ])).rows[0].id as number;
      return [await add(INVITED, "invited"), await add(DISABLED, "disabled")];
    });
  });

  afterAll(async () => {
    const owner = new pg.Client({ connectionString: process.env.DATABASE_URL_OWNER });
    await owner.connect();
    await owner.query("DELETE FROM activity_log WHERE actor_id IN ($1, $2)", [invitedId, disabledId]);
    await owner.query("DELETE FROM users WHERE id IN ($1, $2)", [invitedId, disabledId]);
    await owner.end();
  });

  it("finds an invited person by exact email, and nobody for an unknown one", async () => {
    expect(await findUserForSignIn(INVITED)).toEqual({ id: invitedId, status: "invited" });
    expect(await findUserForSignIn("nobody@example.com")).toBeNull();
  });

  it("matches email case-insensitively (citext), as Google may change capitals", async () => {
    expect((await findUserForSignIn(INVITED.toUpperCase()))?.id).toBe(invitedId);
  });

  it("first sign-in turns 'invited' into 'active' and logs auth.first_login once", async () => {
    await recordSignIn(invitedId);
    await recordSignIn(invitedId);
    const { status, logins } = await asSystem("test", async (tx) => ({
      status: (await tx.query("SELECT status FROM users WHERE id = $1", [invitedId])).rows[0].status,
      logins: (await tx.query("SELECT count(*)::int AS n FROM activity_log WHERE actor_id = $1 AND action = 'auth.first_login'", [invitedId])).rows[0].n,
    }));
    expect([status, logins]).toEqual(["active", 1]);
  });

  it("loads the signed-in user's current role and team on every request", async () => {
    expect(await loadSessionUser(invitedId)).toMatchObject({ id: invitedId, role: "member", email: INVITED });
  });

  it("a disabled user is treated as signed out immediately (D-41)", async () => {
    expect(await loadSessionUser(disabledId)).toBeNull();
  });
});
