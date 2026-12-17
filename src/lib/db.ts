import pg from "pg";
import { teamOf, type AppUser } from "@/lib/identity";
import { log } from "@/lib/log";

// The pools are private to this file (D-43). The rest of the app can only reach the database through:
//   asUser(user, fn)      → as hub_app, inside a transaction with the user's identity set,
//                            so row-level security filters every query (D-23)
//   asSystem(reason, fn)  → as hub_job (bypasses RLS) for the pipeline and sign-in lookup;
//                            every use is logged with its reason
// Pools are created on first use, so importing this file never opens a connection.
let appPool: pg.Pool | undefined;
let jobPool: pg.Pool | undefined;

function create(envName: string): pg.Pool {
  const connectionString = process.env[envName];
  if (!connectionString) throw new Error(`Missing ${envName} (see .env.example)`);
  return new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 3000 });
}
const app = () => (appPool ??= create("DATABASE_URL"));
const job = () => (jobPool ??= create("DATABASE_URL_JOB"));

export type Tx = pg.PoolClient;

// Runs fn in one transaction as the given user. The identity is set with set_config(..., true),
// which lasts only until COMMIT/ROLLBACK — a pooled connection never carries it to the next request.
export async function asUser<T>(user: AppUser, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const client = await app().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `SELECT set_config('app.user_id', $1, true), set_config('app.role', $2, true),
              set_config('app.team_id', $3, true), set_config('app.org_id', $4, true)`,
      [String(user.id), user.role, String(teamOf(user) ?? ""), String(user.orgId ?? "")],
    );
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// Runs fn in one transaction as the pipeline account. Only for work with no signed-in user
// (daily scan, sign-in lookup) or after the caller has already checked permission.
export async function asSystem<T>(reason: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  log.debug({ db: "system", reason }, "system database access");
  const client = await job().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// True if the database answers a trivial query; used by /api/health. Touches no table.
export async function pingDb(): Promise<boolean> {
  try {
    await app().query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
