import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asSystem } from "@/lib/db";
import type { AppUser } from "@/lib/identity";
import { assignFinding, fixPushed, getFinding, listFindings, FindingFilters } from "@/services/findings";
import { listActivity, orgStats, teamStats } from "@/services/org";
import { addRepo } from "@/services/repos";
import { changeUser, inviteUser, listUsers } from "@/services/users";

// Step 3.10 — role separation (S-05, R-08) and data separation through the services the API uses,
// against the real database. Evaluation cases E7, E8, E9.

const OWNER = "svc-test";
let admin: AppUser, manager: AppUser, member: AppUser, platformManager: AppUser;
let worker: AppUser; // a second Payments member, created for these tests
let paymentsTeam: number, platformTeam: number;
let paymentsFinding: number, platformFinding: number;
let activityBefore: number;

const user = (row: { id: number; role: AppUser["role"]; org_id: number | null; team_id: number | null }): AppUser =>
  ({ id: row.id, role: row.role, orgId: row.org_id, teamId: row.team_id });
const deniedCount = (actor: number) =>
  asSystem("test", async (tx) => (await tx.query("SELECT count(*)::int AS n FROM activity_log WHERE actor_id = $1 AND action = 'permission.denied'", [actor])).rows[0].n);

describe.skipIf(!process.env.DATABASE_URL_JOB)("services — who may do what", () => {
  beforeAll(async () => {
    await asSystem("test setup", async (tx) => {
      activityBefore = (await tx.query("SELECT coalesce(max(id), 0)::int AS m FROM activity_log")).rows[0].m;
      const byName = async (name: string) => user((await tx.query("SELECT id, role, org_id, team_id FROM users WHERE name = $1", [name])).rows[0]);
      admin = await byName("Test Admin");
      manager = await byName("Test Manager");
      member = await byName("Test Member");
      platformManager = await byName("Platform Manager");
      paymentsTeam = manager.teamId!;
      platformTeam = platformManager.teamId!;
      worker = user((await tx.query(
        "INSERT INTO users (email, name, role, org_id, team_id, status) VALUES ('svc-test-worker@example.com', 'Worker', 'member', $1, $2, 'active') RETURNING id, role, org_id, team_id",
        [manager.orgId, paymentsTeam],
      )).rows[0]);
      const finding = async (team: number) => {
        const repo = (await tx.query("INSERT INTO repos (team_id, owner, name) VALUES ($1, $2, 'demo') RETURNING id", [team, OWNER])).rows[0].id;
        return (await tx.query("INSERT INTO findings (repo_id, package, version, status, rank_reason) VALUES ($1, 'jquery', '2.2.4', 'open', 'test') RETURNING id", [repo])).rows[0].id as number;
      };
      paymentsFinding = await finding(paymentsTeam);
      platformFinding = await finding(platformTeam);
    });
  });

  afterAll(async () => {
    const owner = new pg.Client({ connectionString: process.env.DATABASE_URL_OWNER });
    await owner.connect();
    await owner.query("DELETE FROM activity_log WHERE id > $1", [activityBefore]); // everything these tests logged
    await owner.query("DELETE FROM repos WHERE owner = $1", [OWNER]);
    await owner.query("DELETE FROM users WHERE email LIKE 'svc-test-%@example.com'");
    await owner.end();
  });

  describe("findings", () => {
    it("a Member's fix queue holds only their team's findings", async () => {
      const rows = await listFindings(member, FindingFilters.parse({}));
      expect(rows.every((r) => r.team_id === paymentsTeam)).toBe(true);
      expect(rows.some((r) => r.id === paymentsFinding)).toBe(true);
      expect(rows.some((r) => r.id === platformFinding)).toBe(false);
    });

    it("opening another team's finding by id answers 404 — it looks like it doesn't exist (E8)", async () => {
      await expect(getFinding(member, platformFinding)).rejects.toMatchObject({ status: 404 });
    });

    it("a Member can't assign, and the refusal is recorded even though the action is rolled back (E9)", async () => {
      const before = await deniedCount(member.id);
      await expect(assignFinding(member, paymentsFinding, worker.id)).rejects.toMatchObject({ status: 403 });
      expect(await deniedCount(member.id)).toBe(before + 1);
    });

    it("a Manager can't give a finding to someone outside the repo's team", async () => {
      await expect(assignFinding(manager, paymentsFinding, platformManager.id)).rejects.toMatchObject({ status: 400 });
    });

    it("a Manager assigns within the team, and it's logged", async () => {
      await expect(assignFinding(manager, paymentsFinding, worker.id)).resolves.toMatchObject({ assigneeName: "Worker" });
      const timeline = (await getFinding(manager, paymentsFinding)).timeline.map((t: { action: string }) => t.action);
      expect(timeline).toContain("finding.assigned");
    });

    it("a Member can't press 'Fix pushed' on a finding assigned to someone else", async () => {
      await expect(fixPushed(member, paymentsFinding)).rejects.toMatchObject({ status: 403 });
    });
  });

  describe("repos", () => {
    it("rejects anything that isn't https://github.com/<owner>/<repo> (E7)", async () => {
      await expect(addRepo(manager, { url: "https://evil.com/a/b" })).rejects.toMatchObject({ status: 400 });
      await expect(addRepo(manager, { url: "https://github.com/a/b/../../c" })).rejects.toMatchObject({ status: 400 });
    });

    it("a Member can't add repos", async () => {
      await expect(addRepo(member, { url: "https://github.com/svc-test/other" })).rejects.toMatchObject({ status: 403 });
    });
  });

  describe("users", () => {
    it("emails: Admin sees all, a Manager sees own team, a Member sees none (D-34)", async () => {
      const forMember = await listUsers(member);
      expect(forMember.length).toBeGreaterThan(0);
      expect(forMember.every((u) => u.email === null)).toBe(true);
      const forManager = await listUsers(manager);
      expect(forManager.every((u) => u.team_id === paymentsTeam && u.email !== null)).toBe(true);
      const forAdmin = await listUsers(admin);
      expect(forAdmin.some((u) => u.team_id === platformTeam && u.email !== null)).toBe(true);
    });

    it("a Manager can't invite a Manager (E9) but can invite a Member into their own team", async () => {
      await expect(inviteUser(manager, { email: "svc-test-mgr@example.com", name: "X", role: "manager", teamId: paymentsTeam })).rejects.toMatchObject({ status: 403 });
      await expect(inviteUser(manager, { email: "svc-test-mem@example.com", name: "Y", role: "member", teamId: platformTeam })).rejects.toMatchObject({ status: 403 });
      await expect(inviteUser(manager, { email: "svc-test-mem@example.com", name: "Y", role: "member", teamId: paymentsTeam })).resolves.toHaveProperty("id");
    });

    it("inviting an email twice is a conflict", async () => {
      await expect(inviteUser(admin, { email: "svc-test-mem@example.com", name: "Y", role: "member", teamId: paymentsTeam })).rejects.toMatchObject({ status: 409 });
    });

    it("only an Admin changes people", async () => {
      await expect(changeUser(manager, worker.id, { role: "manager" })).rejects.toMatchObject({ status: 403 });
    });

    it("moving someone to another team unassigns their open findings and flags them for the Manager (D-25)", async () => {
      const result = await changeUser(admin, worker.id, { teamId: platformTeam });
      expect(result.unassignedFindings).toBe(1);
      const f = await getFinding(admin, paymentsFinding);
      expect([f.assignee_id, f.needs_reassignment]).toEqual([null, true]);
      expect(f.timeline.map((t: { action: string }) => t.action)).toContain("finding.unassigned_by_move");
    });
  });

  describe("dashboards and activity", () => {
    it("team stats count what RLS lets the user see", async () => {
      const s = await teamStats(manager);
      expect(s.summary.open).toBeGreaterThanOrEqual(1);
      expect(s.weekly).toHaveLength(6);
    });

    it("the org summary is Admin-only", async () => {
      await expect(orgStats(manager)).rejects.toMatchObject({ status: 403 });
      expect((await orgStats(admin)).byTeam.length).toBeGreaterThanOrEqual(2);
    });

    it("a Member can't read the activity log; a Manager sees only their team's", async () => {
      await expect(listActivity(member, { page: 1 })).rejects.toMatchObject({ status: 403 });
      const rows = await listActivity(manager, { page: 1 });
      expect(rows.every((r) => r.team === "Payments")).toBe(true);
    });
  });
});
