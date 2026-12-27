import Link from "next/link";
import { Door } from "@/components/Door";
import { button } from "@/components/ui";

// P2 Not invited (docs/ui-spec.md). Shows no data; nothing was created.
// The email is deliberately not shown or passed in the URL (no personal data in URLs).
export default function NotInvitedPage() {
  return (
    <Door title="You're not invited yet">
      <p className="mt-2 text-lg">This Google account doesn&apos;t have access to Team Data Hub. Ask your Admin to invite your email address, then sign in again.</p>
      <Link href="/signin" className={`${button.primary} mt-7 min-h-11 px-5 text-base`}>Back to sign in</Link>
    </Door>
  );
}
