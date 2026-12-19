import Link from "next/link";
import { FindingActions } from "@/components/FindingActions";
import { Shell } from "@/components/Shell";
import { Badge, Card, Chip, EmptyState, Notice, PageTitle, SeverityBadge, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { FindingFilters, listFindings } from "@/services/findings";
import { teamStats } from "@/services/org";
import { can } from "@/services/permissions";
import { listRepos } from "@/services/repos";
import { listUsers } from "@/services/users";

// P3 Fix queue (docs/ui-spec.md): summary strip, reassignment banner, filters, ranked table with row actions.
export default async function FixQueue({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]).filter(([, v]) => v));
  const parsed = FindingFilters.safeParse(raw);
  const filters = parsed.success ? parsed.data : FindingFilters.parse({});

  const [findings, stats, repos, people] = await Promise.all([
    listFindings(user, filters),
    teamStats(user, filters.team),
    listRepos(user),
    listUsers(user),
  ]);
  const peopleByTeam = new Map<number, { id: number; name: string | null }[]>();
  for (const p of people) if (p.team_id && p.status !== "disabled") peopleByTeam.set(p.team_id, [...(peopleByTeam.get(p.team_id) ?? []), { id: p.id, name: p.name }]);

  // Builds a link that changes one filter and keeps the others.
  const link = (change: Record<string, string | undefined>) => {
    const next = new URLSearchParams(raw as Record<string, string>);
    for (const [k, v] of Object.entries(change)) {
      if (v === undefined) next.delete(k);
      else next.set(k, v);
    }
    const q = next.toString();
    return q ? `/?${q}` : "/";
  };
  const s = stats.summary;
  const isMember = user.role === "member";

  return (
    <Shell user={user} current="/">
      <PageTitle title="Fix queue" context={`${repos.length} repo${repos.length === 1 ? "" : "s"} · ranked: actively exploited → chance of exploitation → severity`} />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Open" value={s.open} href={link({ status: undefined, filter: undefined })} />
        <StatCard label="Actively exploited" value={s.exploited} tone="danger" />
        {isMember ? (
          <StatCard label="Assigned to me" value={s.mine} href={link({ filter: "mine" })} />
        ) : (
          <StatCard label="Needs reassignment" value={s.needs_reassignment} tone="warning" href={link({ filter: "needs_reassignment" })} />
        )}
        <StatCard label="Closed this month" value={s.closed_this_month} tone="success" href={link({ status: "closed" })} />
      </div>

      {!isMember && s.needs_reassignment > 0 && (
        <Notice tone="warning">
          {s.needs_reassignment} finding{s.needs_reassignment === 1 ? " needs" : "s need"} reassignment — the owner moved team or left.{" "}
          <Link className="underline" href={link({ filter: "needs_reassignment" })}>Show them</Link>
        </Notice>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Chip href={link({ status: undefined })} active={filters.status === "open"}>Open</Chip>
        <Chip href={link({ status: "closed" })} active={filters.status === "closed"}>Closed</Chip>
        <Chip href={link({ filter: filters.filter === "mine" ? undefined : "mine" })} active={filters.filter === "mine"}>Mine</Chip>
        {!isMember && (
          <Chip href={link({ filter: filters.filter === "needs_reassignment" ? undefined : "needs_reassignment" })} active={filters.filter === "needs_reassignment"}>Needs reassignment</Chip>
        )}
        <Chip href={link({ hide_dev: filters.hide_dev ? undefined : "true" })} active={filters.hide_dev}>Hide dev</Chip>
        {(["critical", "high", "moderate", "low"] as const).map((sev) => (
          <Chip key={sev} href={link({ severity: filters.severity === sev ? undefined : sev })} active={filters.severity === sev}>{sev[0].toUpperCase() + sev.slice(1)}</Chip>
        ))}
        {repos.length > 1 && repos.map((r) => (
          <Chip key={r.id} href={link({ repo: filters.repo === r.id ? undefined : String(r.id) })} active={filters.repo === r.id}>{r.name}</Chip>
        ))}
        {(filters.filter || filters.severity || filters.repo || filters.hide_dev || filters.status === "closed") && <Chip href="/">Clear filters</Chip>}
      </div>

      <Card className="overflow-x-auto p-0">
        {findings.length === 0 ? (
          repos.length === 0 ? (
            <EmptyState title="No repos yet">{can(user, "repo.add", { teamId: user.teamId }) ? <Link href="/repos" className="text-primary">Add a repo</Link> : "Ask your Manager to add a repo."}</EmptyState>
          ) : (
            <EmptyState title="No known flaws matched in these lockfiles.">This does not mean the code is safe.</EmptyState>
          )
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-ink-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2">#</th><th className="px-3 py-2">Package</th><th className="px-3 py-2">Repo</th>
                <th className="px-3 py-2">Why it ranks here</th><th className="px-3 py-2">Fix</th><th className="px-3 py-2">Owner</th>
                {filters.status === "open" && <th className="px-3 py-2">Action</th>}
              </tr>
            </thead>
            <tbody>
              {findings.map((f, i) => (
                <tr key={f.id} className={`border-b border-line align-top last:border-0 ${f.in_kev ? "bg-[#fffafb]" : ""}`}>
                  <td className="px-3 py-2 tabular-nums text-ink-muted">{i + 1}</td>
                  <td className="px-3 py-2">
                    <Link href={`/findings/${f.id}`} className="font-medium hover:text-primary">{f.package}@{f.version}</Link>{" "}
                    {f.is_dev && <Badge tone="neutral">dev</Badge>}
                  </td>
                  <td className="px-3 py-2 text-ink-muted">{f.repo}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {f.in_kev && <Badge tone="danger">Exploited</Badge>}
                      {f.max_epss !== null && <Badge tone="info">EPSS {Math.round(f.max_epss * 100) || "<1"}%</Badge>}
                      <SeverityBadge rank={f.max_severity_rank} />
                      <span className="text-xs text-ink-muted">{f.flaw_count} flaw{f.flaw_count === 1 ? "" : "s"}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs">{f.status === "closed" ? <Badge tone="success">Proven fixed {f.evidence_commit_sha?.slice(0, 7)}</Badge> : f.fix_hint}</td>
                  <td className="px-3 py-2 text-xs">{f.assignee_name ?? (f.needs_reassignment ? <Badge tone="warning">Reassign</Badge> : <span className="text-ink-muted">—</span>)}</td>
                  {filters.status === "open" && (
                    <td className="px-3 py-2">
                      <FindingActions
                        findingId={f.id}
                        assigneeId={f.assignee_id}
                        people={peopleByTeam.get(f.team_id) ?? []}
                        canAssign={can(user, "finding.assign", { teamId: f.team_id })}
                        canFixPushed={can(user, "finding.fix_pushed", { teamId: f.team_id, assigneeId: f.assignee_id })}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </Shell>
  );
}
