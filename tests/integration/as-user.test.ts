import { describe, expect, it } from "vitest";
import { asSystem, asUser } from "@/lib/db";
import type { AppUser } from "@/lib/identity";

// asUser must set the identity so row-level security filters rows (D-23, D-43).
// The full per-role suite comes in step 3.4.
describe.skipIf(!process.env.DATABASE_URL)("asUser / asSystem", () => {
  async function team(name: string) {
    return asSystem("test setup", async (tx) => {
      const { rows } = await tx.query("SELECT id, org_id FROM teams WHERE name = $1", [name]);
      return rows[0] as { id: number; org_id: number };
    });
  }

  it("a Payments member sees only Payments people", async () => {
    const payments = await team("Payments");
    const member: AppUser = { id: 0, role: "member", orgId: payments.org_id, teamId: payments.id };
    const teams = await asUser(member, async (tx) => {
      const { rows } = await tx.query("SELECT DISTINCT team_id FROM users");
      return rows.map((r) => r.team_id);
    });
    expect(teams).toEqual([payments.id]);
  });

  it("an Admin sees every team", async () => {
    const admin: AppUser = { id: 0, role: "admin", orgId: null, teamId: null };
    const count = await asUser(admin, async (tx) => (await tx.query("SELECT count(*)::int AS n FROM teams")).rows[0].n);
    expect(count).toBe(2);
  });
});
