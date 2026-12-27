import type { ReactNode } from "react";
import { asUser } from "@/lib/db";
import type { SessionUser } from "@/lib/signin";
import { AppBar } from "./AppBar";

// Every signed-in page: app bar + centred content (max 1240px, ui-spec §2).
export async function Shell({ user, current, children }: { user: SessionUser; current: string; children: ReactNode }) {
  const teamName = user.teamId
    ? await asUser(user, async (tx) => (await tx.query("SELECT name FROM teams WHERE id = $1", [user.teamId])).rows[0]?.name ?? null)
    : null;
  return (
    <>
      <AppBar user={user} teamName={teamName} current={current} />
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-7 sm:px-6">{children}</main>
    </>
  );
}
