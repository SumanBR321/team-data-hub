import pg from "pg";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Needs a migrated + seeded database (npm run db:setup && npm run db:migrate && npm run db:seed).
const url = process.env.DATABASE_URL_OWNER;

describe.skipIf(!url)("database after migrate + seed", () => {
  const client = new pg.Client({ connectionString: url });
  beforeAll(() => client.connect());
  afterAll(() => client.end());

  it("has all 11 tables", async () => {
    const { rows } = await client.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name <> 'schema_migrations' ORDER BY table_name`,
    );
    expect(rows.map((r) => r.table_name)).toEqual([
      "activity_log", "dependencies", "finding_vulnerabilities", "findings", "organisations",
      "raw_responses", "repos", "scan_runs", "teams", "users", "vulnerabilities",
    ]);
  });

  it("has row-level security switched on for the 9 team tables", async () => {
    const { rows } = await client.query(
      "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public' AND rowsecurity",
    );
    expect(rows[0].n).toBe(9);
  });

  it("seeds one organisation with two teams and a manager + member in each", async () => {
    const { rows } = await client.query(
      `SELECT t.name, count(*) FILTER (WHERE u.role = 'manager')::int AS managers,
              count(*) FILTER (WHERE u.role = 'member')::int AS members
       FROM teams t JOIN users u ON u.team_id = t.id GROUP BY t.name ORDER BY t.name`,
    );
    expect(rows).toEqual([
      { name: "Payments", managers: 1, members: 1 },
      { name: "Platform", managers: 1, members: 1 },
    ]);
  });

  it("runs every example query without errors", async () => {
    const sql = readFileSync("db/queries/examples.sql", "utf8");
    await expect(client.query(sql)).resolves.toBeDefined();
  });

  it("refuses a second open finding for the same package@version in a repo", async () => {
    await client.query("BEGIN");
    try {
      const team = await client.query("SELECT id FROM teams WHERE name = 'Payments'");
      const repo = await client.query(
        "INSERT INTO repos (team_id, owner, name) VALUES ($1, 'test', 'unique-check') RETURNING id",
        [team.rows[0].id],
      );
      const insert = () =>
        client.query(
          "INSERT INTO findings (repo_id, package, version, status, rank_reason) VALUES ($1, 'jquery', '3.4.1', 'open', 'x')",
          [repo.rows[0].id],
        );
      await insert();
      await expect(insert()).rejects.toThrow(/findings_one_open_per_package/);
    } finally {
      await client.query("ROLLBACK");
    }
  });
});
