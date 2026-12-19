import { requireUser, signOut } from "@/lib/auth";
import { asUser } from "@/lib/db";

// Temporary home after sign-in (step 3.9): proves who is signed in and what row-level security lets them see.
// The real fix queue (docs/ui-spec.md P3) replaces this in step 3.11.
export default async function Home() {
  const user = await requireUser();
  const seen = await asUser(user, async (tx) => {
    const { rows } = await tx.query(
      `SELECT (SELECT count(*) FROM repos)::int AS repos,
              (SELECT count(*) FROM findings WHERE status = 'open')::int AS open_findings,
              (SELECT string_agg(name, ', ' ORDER BY name) FROM teams) AS teams`,
    );
    return rows[0] as { repos: number; open_findings: number; teams: string | null };
  });
  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <div className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Signed in as {user.name ?? "user"}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Role: <strong className="text-ink">{user.role}</strong> · Teams you can see: <strong className="text-ink">{seen.teams ?? "none"}</strong>
        </p>
        <p className="mt-4 text-sm">
          Row-level security lets you see <strong>{seen.repos}</strong> repos and <strong>{seen.open_findings}</strong> open findings.
        </p>
        <form
          className="mt-6"
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/signin" });
          }}
        >
          <button type="submit" className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-surface-tint">
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
