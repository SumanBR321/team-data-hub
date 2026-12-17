// One-time setup, run with the PostgreSQL superuser (POSTGRES_SUPERUSER_URL):
// creates the 3 limited accounts and the database. Safe to run again.
// Account names and passwords come from the DATABASE_URL* settings in .env, never from code.
import pg from "pg";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} (see .env.example)`);
  return value;
}

const superUrl = required("POSTGRES_SUPERUSER_URL");
const accounts = {
  owner: new URL(required("DATABASE_URL_OWNER")),
  app: new URL(required("DATABASE_URL")),
  job: new URL(required("DATABASE_URL_JOB")),
};
const dbName = accounts.owner.pathname.slice(1); // "/team_data_hub" → "team_data_hub"

async function main() {
  const admin = new pg.Client({ connectionString: superUrl });
  await admin.connect();
  try {
    const roleOptions = { owner: "NOBYPASSRLS", app: "NOBYPASSRLS", job: "BYPASSRLS" } as const;
    for (const [kind, url] of Object.entries(accounts) as [keyof typeof accounts, URL][]) {
      const user = decodeURIComponent(url.username);
      const password = decodeURIComponent(url.password);
      // CREATE ROLE can't take $1 parameters, so names/passwords are escaped by the pg library.
      const ident = admin.escapeIdentifier(user);
      const secret = admin.escapeLiteral(password);
      const exists = await admin.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [user]);
      const verb = exists.rowCount ? "ALTER" : "CREATE";
      await admin.query(`${verb} ROLE ${ident} LOGIN PASSWORD ${secret} ${roleOptions[kind]}`);
      console.log(`${verb === "CREATE" ? "created" : "updated"} role ${user} (${roleOptions[kind]})`);
    }

    const ownerName = admin.escapeIdentifier(decodeURIComponent(accounts.owner.username));
    const db = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (!db.rowCount) {
      await admin.query(`CREATE DATABASE ${admin.escapeIdentifier(dbName)} OWNER ${ownerName}`);
      console.log(`created database ${dbName}`);
    } else {
      console.log(`database ${dbName} already exists`);
    }
  } finally {
    await admin.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
