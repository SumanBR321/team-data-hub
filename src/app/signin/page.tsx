import { redirect } from "next/navigation";
import { Door } from "@/components/Door";
import { button } from "@/components/ui";
import { currentUser, signIn } from "@/lib/auth";

// P1 Sign in (docs/ui-spec.md). Public.
export default async function SignInPage() {
  if (await currentUser()) redirect("/");
  return (
    <Door title="Team Data Hub">
      <p className="mt-2 text-lg">One ranked fix list for your team&apos;s npm repos. A finding closes only when a rescan proves the fix.</p>
      <form
        className="mt-7"
        action={async () => {
          "use server";
          await signIn("google", { redirectTo: "/" });
        }}
      >
        <button type="submit" className={`${button.primary} min-h-11 px-5 text-base`}>Sign in with Google</button>
      </form>
      <p className="mt-4 text-sm">Access is by invitation.</p>
    </Door>
  );
}
