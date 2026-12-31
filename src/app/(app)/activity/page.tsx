import type { Metadata } from "next";
import Link from "next/link";
import { ACTIVITY_FILTERS, activityText } from "@/components/activityText";
import { NavSelect } from "@/components/NavSelect";
import { Shell } from "@/components/Shell";
import { dateTime, EmptyState, Forbidden, link as linkStyle, PageTitle, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ActivityQuery, listActivity } from "@/services/org";

export const metadata: Metadata = { title: "Activity" };

// P9 Activity: who did what, newest first (Manager: own team, Admin: all). 50 per page.
export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  if (user.role === "member") return <Shell user={user} current="/activity"><Forbidden /></Shell>;
  const sp = await searchParams;
  const q = ActivityQuery.safeParse({ action: sp.action, page: sp.page });
  const query = q.success ? q.data : { page: 1 };
  const rows = await listActivity(user, query);
  const link = (action?: string, page = 1) => `/activity?${new URLSearchParams({ ...(action ? { action } : {}), ...(page > 1 ? { page: String(page) } : {}) })}`;
  return (
    <Shell user={user} current="/activity">
      <PageTitle title="Activity">{user.role === "admin" ? "What happened in every team, newest first." : "What happened in your team, newest first."}</PageTitle>
      <div className="mb-3">
        <NavSelect label="Kind of activity" value={query.action ?? ""} options={[{ value: "", label: "All activity", href: link() }, ...Object.entries(ACTIVITY_FILTERS).map(([value, label]) => ({ value, label, href: link(value) }))]} />
      </div>
      <Panel>
        {rows.length === 0 ? <EmptyState title="Nothing here yet">Scans, assignments and fixes appear here as they happen.</EmptyState> : (
          <ul className="text-sm">
            {rows.map((r) => (
              <li key={r.id} className="grid gap-x-4 border-b border-line px-5 py-2.5 last:border-0 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]">
                <span className="text-ink-muted tabular-nums">{dateTime(r.at)}</span>
                <span>
                  <strong className="font-semibold">{r.actor}</strong> {activityText(r.action, r.details)}
                  {r.entity_type === "finding" && <>{" "}<Link className={linkStyle} href={`/findings/${r.entity_id}`}>{r.details?.package ? `${r.details.package}@${r.details.version}` : `finding ${r.entity_id}`}</Link></>}
                  {r.details?.error && <span className="block text-red-text">{r.details.error}</span>}
                </span>
                {r.team && <span className="text-ink-muted">{r.team}</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="mt-4 flex gap-6">
        {query.page > 1 && <Link className={linkStyle} href={link(query.action, query.page - 1)}>Newer</Link>}
        {rows.length === 50 && <Link className={linkStyle} href={link(query.action, query.page + 1)}>Older</Link>}
      </div>
    </Shell>
  );
}
