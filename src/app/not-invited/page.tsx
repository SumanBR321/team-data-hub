import Link from "next/link";

// P2 Not invited (docs/ui-spec.md) — the video's failure case. Shows no data; nothing was created.
// The email is deliberately not shown or passed in the URL (no personal data in URLs).
export default function NotInvitedPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
        <h1 className="mb-2 text-lg font-semibold">You&apos;re not invited yet</h1>
        <p className="mb-6 text-sm text-ink-muted">
          This Google account doesn&apos;t have access to Team Data Hub. Ask your Admin to invite your email address, then sign in again.
        </p>
        <Link href="/signin" className="text-sm font-medium text-primary hover:text-primary-hover">
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
