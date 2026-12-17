import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asSystem, asUser } from "@/lib/db";
import type { AppUser } from "@/lib/identity";

// Step 3.4 — data separation (S-05, R-07, D-23).
// Row-level security in PostgreSQL decides WHICH ROWS each person can see or change.
// (Which ACTIONS a role may take — assign, invite… — is tested with the can() module in step 3.10.)
//
// Fixture: one repo + one finding (with one linked flaw) + one activity entry in EACH team,
// created as the system account and removed afterwards.

const FIXTURE_OWNER = "rls-fixture";
const FIXTURE_VULN = "TEST-RLS-0001";

type Team = { id: number; orgId: number };
let payments: Team;
let platform: Team;

const member = (t: Team): AppUser => ({ id: 0, role: "member", orgId: t.orgId, teamId: t.id });
const manager = (t: Team): AppUser => ({ id: 0, role: "manager", orgId: t.orgId, teamId: t.id });
const admin: AppUser = { id: 0, role: "admin", orgId: null, teamId: null };

// Which team ids does this person see in a table? (repos/users have team_id directly;
// findings, scan_runs and dependencies are reached through their repo)
async function visibleTeams(user: AppUser, sql: string): Promise<number[]> {
  return asUser(user, async (tx) => (await tx.query(sql)).rows.map((r) => r.team_id).sort());
}
const REPOS = `SELECT DISTINCT team_id FROM repos WHERE owner = '${FIXTURE_OWNER}'`;
const FINDINGS = `SELECT DISTINCT r.team_id FROM findings f JOIN repos r ON r.id = f.repo_id WHERE r.owner = '${FIXTURE_OWNER}'`;
const FINDING_LINKS = `SELECT DISTINCT r.team_id FROM finding_vulnerabilities fv
  JOIN findings f ON f.id = fv.finding_id JOIN repos r ON r.id = f.repo_id WHERE fv.vulnerability_id = '${FIXTURE_VULN}'`;
const USERS = "SELECT DISTINCT team_id FROM users WHERE team_id IS NOT NULL";
const ACTIVITY = "SELECT DISTINCT team_id FROM activity_log WHERE action = 'test.rls'";

describe.skipIf(!process.env.DATABASE_URL)("data separation by organisation, team and user (row-level security)", () => {
  beforeAll(async () => {
    await asSystem("rls test fixture", async (tx) => {
      const teams = await tx.query("SELECT id, org_id FROM teams WHERE name IN ('Payments','Platform') ORDER BY name");
      [payments, platform] = teams.rows.map((r) => ({ id: r.id, orgId: r.org_id }));
      await tx.query(
        `INSERT INTO vulnerabilities (id, severity_rank, osv_modified) VALUES ($1, 2, now()) ON CONFLICT (id) DO NOTHING`,
        [FIXTURE_VULN],
      );
      for (const team of [payments, platform]) {
        const repo = await tx.query("INSERT INTO repos (team_id, owner, name) VALUES ($1, $2, 'demo') RETURNING id", [
          team.id,
          FIXTURE_OWNER,
        ]);
        const finding = await tx.query(
          "INSERT INTO findings (repo_id, package, version, status, rank_reason) VALUES ($1, 'jquery', '3.4.1', 'open', 'test') RETURNING id",
          [repo.rows[0].id],
        );
        await tx.query("INSERT INTO finding_vulnerabilities (finding_id, vulnerability_id) VALUES ($1, $2)", [
          finding.rows[0].id,
          FIXTURE_VULN,
        ]);
        await tx.query("INSERT INTO activity_log (action, org_id, team_id) VALUES ('test.rls', $1, $2)", [team.orgId, team.id]);
      }
    });
  });

  afterAll(async () => {
    // activity_log is append-only for the app and job accounts, so its test rows are removed by the owner.
    const owner = new pg.Client({ connectionString: process.env.DATABASE_URL_OWNER });
    await owner.connect();
    await owner.query("DELETE FROM activity_log WHERE action = 'test.rls'");
    await owner.query("DELETE FROM repos WHERE owner = $1", [FIXTURE_OWNER]); // cascades to findings + links
    await owner.query("DELETE FROM vulnerabilities WHERE id = $1", [FIXTURE_VULN]);
    await owner.end();
  });

  describe.each([
    ["repos", REPOS],
    ["findings", FINDINGS],
    ["finding_vulnerabilities", FINDING_LINKS],
    ["users", USERS],
    ["activity_log", ACTIVITY],
  ])("%s", (_table, sql) => {
    it("a Payments member sees only Payments rows", async () => {
      expect(await visibleTeams(member(payments), sql)).toEqual([payments.id]);
    });
    it("a Platform manager sees only Platform rows", async () => {
      expect(await visibleTeams(manager(platform), sql)).toEqual([platform.id]);
    });
    it("an Admin sees both teams", async () => {
      expect(await visibleTeams(admin, sql)).toEqual([payments.id, platform.id].sort());
    });
    it("a user with no team sees nothing (fails closed)", async () => {
      const noTeam: AppUser = { id: 0, role: "member", orgId: payments.orgId, teamId: null };
      expect(await visibleTeams(noTeam, sql)).toEqual([]);
    });
  });

  it("organisations: a member sees only their own organisation", async () => {
    const orgs = await asUser(member(payments), async (tx) => (await tx.query("SELECT id FROM organisations")).rows);
    expect(orgs).toEqual([{ id: payments.orgId }]);
  });

  it("asking for another team's finding by id returns nothing (the API will answer 404)", async () => {
    const platformFindingId = await asUser(admin, async (tx) =>
      (await tx.query(`SELECT f.id FROM findings f JOIN repos r ON r.id = f.repo_id WHERE r.owner = $1 AND r.team_id = $2`, [
        FIXTURE_OWNER,
        platform.id,
      ])).rows[0].id,
    );
    const seen = await asUser(member(payments), async (tx) =>
      (await tx.query("SELECT id FROM findings WHERE id = $1", [platformFindingId])).rowCount,
    );
    expect(seen).toBe(0);
  });

  it("a Payments manager cannot add a repo to the Platform team", async () => {
    await expect(
      asUser(manager(payments), (tx) =>
        tx.query("INSERT INTO repos (team_id, owner, name) VALUES ($1, $2, 'sneaky')", [platform.id, FIXTURE_OWNER]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a Payments manager cannot change a Platform finding (the update silently matches 0 rows)", async () => {
    const changed = await asUser(manager(payments), async (tx) =>
      (await tx.query(
        `UPDATE findings SET rank_reason = 'hacked' WHERE repo_id IN
           (SELECT id FROM repos WHERE owner = $1 AND team_id = $2)`,
        [FIXTURE_OWNER, platform.id],
      )).rowCount,
    );
    expect(changed).toBe(0);
  });

  it("nobody using the web app can edit or delete the activity log", async () => {
    await expect(asUser(admin, (tx) => tx.query("UPDATE activity_log SET action = 'x'"))).rejects.toThrow(/permission denied/);
    await expect(asUser(admin, (tx) => tx.query("DELETE FROM activity_log"))).rejects.toThrow(/permission denied/);
  });

  it("the web app cannot read raw provider data at all, even as Admin", async () => {
    await expect(asUser(admin, (tx) => tx.query("SELECT count(*) FROM raw_responses"))).rejects.toThrow(/permission denied/);
  });

  it("a connection without any identity set sees no rows", async () => {
    const bare = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await bare.connect();
    const { rows } = await bare.query("SELECT count(*)::int AS n FROM repos");
    await bare.end();
    expect(rows[0].n).toBe(0);
  });
});
