"use client";

import Link from "next/link";
import { Door } from "@/components/Door";
import { button } from "@/components/ui";

// A page that failed to load. The reference matches the server's log line; the error itself is never shown.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const ref = (error as { digest?: string } | null)?.digest;
  return (
    <Door title="This page didn't load">
      <p className="mt-2 text-lg">Your data has not changed. Try again, and if it keeps failing, check that the database is running.</p>
      <div className="mt-7 flex flex-wrap items-center gap-5">
        <button type="button" onClick={() => retry()} className={`${button.primary} min-h-11 px-5 text-base`}>Try again</button>
        <Link href="/" className="font-medium underline underline-offset-4">Go to the fix queue</Link>
      </div>
      {ref && <p className="mt-5 text-sm">Reference {ref}</p>}
    </Door>
  );
}
