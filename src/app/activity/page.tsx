import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Card, Chip, EmptyState, Forbidden, PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ActivityQuery, listActivity } from "@/services/org";

const ACTIONS = ["finding.opened", "finding.closed", "finding.assigned", "finding.fix_pushed", "scan.failed", "repo.added", "user.invited", "permission.denied"];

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
      <PageTitle title="Activity" context={user.role === "admin" ? "Everything, newest first" : "Your team, newest first"} />
      <div className="mb-3 flex flex-wrap gap-2">
        <Chip href={link()} active={!query.action}>All</Chip>
        {ACTIONS.map((a) => <Chip key={a} href={link(a)} active={query.action === a}>{a}</Chip>)}
      </div>
      <Card className="p-0">
        {rows.length === 0 ? <EmptyState title="Nothing here yet" /> : (
          <ul>
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-3 border-b border-line px-4 py-2 text-sm last:border-0">
                <span className="w-40 shrink-0 text-xs text-ink-muted">{new Date(r.at).toLocaleString()}</span>
                <span className="font-medium">{r.actor}</span>
                <span>{r.action}</span>
                {r.entity_type === "finding" && <Link className="text-primary" href={`/findings/${r.entity_id}`}>finding #{r.entity_id}</Link>}
                {r.details?.package && <span className="text-ink-muted">{r.details.package}@{r.details.version}</span>}
                {r.details?.error && <span className="text-danger">{r.details.error}</span>}
                {r.team && <span className="text-xs text-ink-muted">· {r.team}</span>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="mt-3 flex gap-3 text-sm">
        {query.page > 1 && <Link className="text-primary" href={link(query.action, query.page - 1)}>← Newer</Link>}
        {rows.length === 50 && <Link className="text-primary" href={link(query.action, query.page + 1)}>Older →</Link>}
      </div>
    </Shell>
  );
}
