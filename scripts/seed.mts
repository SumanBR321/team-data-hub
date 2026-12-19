// Seed data needed to assess the app (S-07). Safe to run again (upserts).
// Real emails come ONLY from .env (D-30); the extra people use example.com addresses
// that can never sign in — they exist so data/role separation can be shown and tested.
import pg from "pg";

const url = process.env.DATABASE_URL_OWNER;
if (!url) throw new Error("Missing DATABASE_URL_OWNER (see .env.example)");

type SeedUser = { email: string; name: string; role: "admin" | "manager" | "member"; team: string | null };

function people(): SeedUser[] {
  const env = (k: string) => process.env[k]?.trim();
  const list: SeedUser[] = [
    { email: env("BOOTSTRAP_ADMIN_EMAIL") ?? "", name: "Bootstrap Admin", role: "admin", team: null },
    { email: env("TEST_ADMIN_EMAIL") ?? "", name: "Test Admin", role: "admin", team: null },
    { email: env("TEST_MANAGER_EMAIL") ?? "", name: "Test Manager", role: "manager", team: "Payments" },
    { email: env("TEST_MEMBER_EMAIL") ?? "", name: "Test Member", role: "member", team: "Payments" },
    { email: "platform.manager@example.com", name: "Platform Manager", role: "manager", team: "Platform" },
    { email: "platform.member@example.com", name: "Platform Member", role: "member", team: "Platform" },
  ];
  return list.filter((u) => u.email !== "");
}

async function main() {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("BEGIN");
    const org = await client.query(
      `INSERT INTO organisations (name) VALUES ('Demo Corp')
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    );
    const orgId: number = org.rows[0].id;

    const teamIds: Record<string, number> = {};
    for (const team of ["Payments", "Platform"]) {
      const row = await client.query(
        `INSERT INTO teams (org_id, name) VALUES ($1, $2)
         ON CONFLICT (org_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [orgId, team],
      );
      teamIds[team] = row.rows[0].id;
    }

    for (const u of people()) {
      const teamId = u.team ? teamIds[u.team] : null;
      await client.query(
        `INSERT INTO users (email, name, role, org_id, team_id)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO UPDATE
           SET name = EXCLUDED.name, role = EXCLUDED.role, org_id = EXCLUDED.org_id, team_id = EXCLUDED.team_id`,
        [u.email, u.name, u.role, teamId ? orgId : null, teamId],
      );
    }
    // Public repos made for security testing, as scan targets (D-47, docs/demo-repos.md).
    // Their findings appear after the first scan: npm run scan:all
    const repos: [string, string, string][] = [
      ["Payments", "snyk-labs", "nodejs-goof"],
      ["Platform", "OWASP", "NodeGoat"],
      ["Platform", "Contrast-Security-OSS", "NodeTestBench"], // lockfile v1 → the failure case (E5)
    ];
    for (const [team, owner, name] of repos) {
      await client.query(
        "INSERT INTO repos (team_id, owner, name) VALUES ($1, $2, $3) ON CONFLICT (team_id, owner, name) DO NOTHING",
        [teamIds[team], owner, name],
      );
    }
    await client.query("COMMIT");

    const counts = await client.query(
      `SELECT (SELECT count(*) FROM organisations) AS organisations,
              (SELECT count(*) FROM teams) AS teams,
              (SELECT count(*) FROM users) AS users,
              (SELECT count(*) FROM repos) AS repos`,
    );
    console.log("seeded:", counts.rows[0]); // counts only — never print emails
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
