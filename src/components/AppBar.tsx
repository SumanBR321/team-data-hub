import Link from "next/link";
import { signOut } from "@/lib/auth";
import type { SessionUser } from "@/lib/signin";
import { Badge } from "./ui";

// App shell (ui-spec §3): links shown by role, user menu with role and Sign out.
export function AppBar({ user, teamName, current }: { user: SessionUser; teamName: string | null; current: string }) {
  const links = [
    { href: "/", label: "Fix queue", show: true },
    { href: "/repos", label: "Repos", show: true },
    { href: "/dashboard", label: "Dashboard", show: user.role !== "member" },
    { href: "/users", label: "Users", show: user.role !== "member" },
    { href: "/activity", label: "Activity", show: user.role !== "member" },
  ];
  return (
    <header className="border-b border-line bg-surface">
      <nav className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-5 gap-y-2 px-6 py-3 text-sm">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
          Team Data Hub
        </Link>
        {links.filter((l) => l.show).map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={current === l.href ? "page" : undefined}
            className={current === l.href ? "border-b-2 border-primary pb-0.5 font-medium text-primary" : "text-ink-muted hover:text-ink"}
          >
            {l.label}
          </Link>
        ))}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-ink-muted">
            {user.name ?? "You"} <Badge tone="primary">{user.role}</Badge>
            {teamName && <span className="ml-1 text-xs">· {teamName}</span>}
          </span>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/signin" });
            }}
          >
            <button type="submit" className="text-ink-muted hover:text-ink">Sign out</button>
          </form>
        </div>
      </nav>
    </header>
  );
}
