import Link from "next/link";
import { signOut } from "@/lib/auth";
import type { SessionUser } from "@/lib/signin";
import { Logo } from "./ui";

// App shell (ui-spec §3): links shown by role, who is signed in, and Sign out.
export function AppBar({ user, teamName, current }: { user: SessionUser; teamName: string | null; current: string }) {
  const links = [
    { href: "/", label: "Fix queue", show: true },
    { href: "/repos", label: "Repos", show: true },
    { href: "/dashboard", label: "Dashboard", show: user.role !== "member" },
    { href: "/users", label: "People", show: user.role !== "member" },
    { href: "/activity", label: "Activity", show: user.role !== "member" },
  ];
  const role = user.role[0].toUpperCase() + user.role.slice(1);
  return (
    <header className="on-dark bg-enamel text-white">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-8 px-4 sm:px-6">
        <Link href="/" className="flex h-14 items-center gap-2.5 text-lg font-bold [font-stretch:112%]">
          <Logo />
          Team Data Hub
        </Link>
        <nav aria-label="Main" className="order-last -mx-4 flex w-[calc(100%+2rem)] justify-between overflow-x-auto px-2 text-sm [scrollbar-width:none] sm:mx-0 sm:justify-start sm:text-base sm:w-full sm:px-0 lg:order-none lg:w-auto">
          {links.filter((l) => l.show).map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={current === l.href ? "page" : undefined}
              className={`flex h-11 items-center border-b-[3px] px-2 sm:px-3 whitespace-nowrap -outline-offset-4 lg:h-14 lg:border-t-[3px] lg:border-t-transparent ${current === l.href ? "border-b-tag-manila font-semibold" : "border-b-transparent text-enamel-soft hover:text-white"}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <span className="hidden text-right leading-tight sm:block">
            <span className="block font-semibold">{user.name ?? "You"}</span>
            <span className="text-enamel-soft">{role}{teamName && `, ${teamName}`}</span>
          </span>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/signin" });
            }}
          >
            <button type="submit" className="min-h-9 rounded border border-enamel-soft/50 px-3 font-medium hover:border-white">Sign out</button>
          </form>
        </div>
      </div>
    </header>
  );
}
