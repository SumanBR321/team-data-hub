import { redirect } from "next/navigation";
import { currentUser, signIn } from "@/lib/auth";

// P1 Sign in (docs/ui-spec.md). Public.
export default async function SignInPage() {
  if (await currentUser()) redirect("/");
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
        <div className="mb-4 flex items-center justify-center gap-2 text-lg font-semibold">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
          Team Data Hub
        </div>
        <p className="mb-6 text-sm text-ink-muted">One ranked fix list for your team&apos;s npm repos.</p>
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/" });
          }}
        >
          <button type="submit" className="w-full rounded-lg bg-dark-button px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            Sign in with Google
          </button>
        </form>
        <p className="mt-6 text-xs text-ink-muted">Access is by invitation.</p>
      </div>
    </main>
  );
}
