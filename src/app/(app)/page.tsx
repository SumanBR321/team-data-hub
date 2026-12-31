import type { Metadata } from "next";
import Link from "next/link";
import { FindingActions } from "@/components/FindingActions";
import { Shell } from "@/components/Shell";
import { NavSelect } from "@/components/NavSelect";
import { BigTag, Chance, EmptyState, link as linkStyle, Notice, Panel, percent, SEVERITY, Severity, Tag, tagTone } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { FindingFilters, listFindings } from "@/services/findings";
import { teamStats } from "@/services/org";
import { can } from "@/services/permissions";
import { listRepos } from "@/services/repos";
import { listUsers } from "@/services/users";

export const metadata: Metadata = { title: "Fix queue" };

// P3 Fix queue (docs/ui-spec.md): the first finding as a large tag, then the rest as a ranked table whose
// columns follow the ranking order (exploited, chance of exploit, severity, flaws).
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

  const isOpen = filters.status === "open";
  const filtered = Boolean(filters.filter || filters.severity || filters.repo || filters.hide_dev || filters.team);
  const first = isOpen ? findings[0] : undefined;
  const rest = first ? findings.slice(1) : findings;

  const actions = (f: (typeof findings)[number], onTag = false) => (
    <FindingActions
      findingId={f.id}
      name={`${f.package}@${f.version}`}
      assigneeId={f.assignee_id}
      ownerName={f.assignee_name}
      needsReassignment={f.needs_reassignment}
      people={peopleByTeam.get(f.team_id) ?? []}
      canAssign={can(user, "finding.assign", { teamId: f.team_id })}
      canFixPushed={can(user, "finding.fix_pushed", { teamId: f.team_id, assigneeId: f.assignee_id })}
      onTag={onTag}
      inRow={!onTag}
    />
  );
  const count = (n: number, label: string, href?: string) => {
    const body = <><span className="text-2xl font-bold tabular-nums [font-stretch:85%]">{n}</span> {label}</>;
    return href ? <Link href={href} className="underline decoration-field underline-offset-4 hover:decoration-ink">{body}</Link> : <span>{body}</span>;
  };

  return (
    <Shell user={user} current="/">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <h1 className="text-[1.75rem] leading-tight font-bold">Fix queue</h1>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          {count(s.open, "open", "/")}
          {count(s.exploited, "exploited now")}
          {isMember ? count(s.mine, "assigned to me", "/?filter=mine") : count(s.needs_reassignment, s.needs_reassignment === 1 ? "needs a new owner" : "need a new owner", "/?filter=needs_reassignment")}
          {count(s.closed_this_month, "closed this month", "/?status=closed")}
        </div>
      </div>

      {!isMember && s.needs_reassignment > 0 && filters.filter !== "needs_reassignment" && (
        <Notice>
          {s.needs_reassignment === 1 ? "1 finding needs" : `${s.needs_reassignment} findings need`} a new owner because the last one moved team or left.{" "}
          <Link className="font-semibold underline underline-offset-4" href={link({ filter: "needs_reassignment" })}>Show {s.needs_reassignment === 1 ? "it" : "them"}</Link>
        </Notice>
      )}

      {first && (
        <BigTag tone={tagTone(first)} className="mb-6">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
            <span className="tag-number hidden text-[7rem] leading-[0.8] sm:block" aria-hidden="true">1</span>
            <div className="min-w-0 flex-[1_1_22rem]">
              <h2 className="text-3xl leading-tight font-bold break-words">
                <span className="tag-number mr-2.5 text-[1.3em] leading-none sm:hidden" aria-hidden="true">1</span>
                <Link href={`/findings/${first.id}`} className="underline-offset-4 hover:underline"><span className="sr-only">Fix first: </span>{first.package}@{first.version}</Link>
              </h2>
              <p className="mt-1 text-lg font-semibold">{first.fix_hint}</p>
              <p className="mt-2 max-w-[60ch]">
                {first.in_kev ? "Attackers are using this now. " : ""}
                {first.max_epss !== null && `${percent(first.max_epss)} chance of an exploit attempt in the next 30 days. `}
                {SEVERITY[first.max_severity_rank]} severity, {first.flaw_count} flaw{first.flaw_count === 1 ? "" : "s"}, in {first.repo}.
              </p>
            </div>
            <div className="text-sm">
              <p className="mb-1 font-medium">Owner</p>
              {actions(first, true)}
            </div>
          </div>
        </BigTag>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded border border-field text-sm font-medium" role="group" aria-label="Status">
          {(["open", "closed"] as const).map((v) => (
            <Link key={v} href={link({ status: v === "open" ? undefined : v })} aria-current={filters.status === v ? "true" : undefined}
              className={`flex min-h-9 items-center px-3.5 -outline-offset-2 ${filters.status === v ? "bg-enamel text-white" : "bg-surface hover:bg-ground"}`}>
              {v === "open" ? "Open" : "Closed"}
            </Link>
          ))}
        </div>
        <NavSelect label="Whose findings" value={filters.filter ?? ""} options={[
          { value: "", label: "Everyone's", href: link({ filter: undefined }) },
          { value: "mine", label: "Assigned to me", href: link({ filter: "mine" }) },
          ...(isMember ? [] : [{ value: "needs_reassignment", label: "Needs a new owner", href: link({ filter: "needs_reassignment" }) }]),
        ]} />
        <NavSelect label="Severity" value={filters.severity ?? ""} options={[
          { value: "", label: "Any severity", href: link({ severity: undefined }) },
          ...(["critical", "high", "moderate", "low"] as const).map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1), href: link({ severity: v }) })),
        ]} />
        {repos.length > 1 && (
          <NavSelect label="Repo" value={filters.repo ? String(filters.repo) : ""} options={[
            { value: "", label: "All repos", href: link({ repo: undefined }) },
            ...repos.map((r) => ({ value: String(r.id), label: r.name as string, href: link({ repo: String(r.id) }) })),
          ]} />
        )}
        <NavSelect label="Development packages" value={filters.hide_dev ? "hide" : ""} options={[
          { value: "", label: "All packages", href: link({ hide_dev: undefined }) },
          { value: "hide", label: "Without dev packages", href: link({ hide_dev: "true" }) },
        ]} />
        {filtered && <Link href={isOpen ? "/" : "/?status=closed"} className={`${linkStyle} px-2 text-sm`}>Clear filters</Link>}
        {findings.length > 0 && <span className="ml-auto text-sm text-ink-muted">Showing {findings.length}</span>}
      </div>

      <details className="mb-4 text-sm">
        <summary className="rounded font-medium text-link underline-offset-4 hover:underline">How the ranking works</summary>
        <div className="mt-2 grid gap-x-10 gap-y-3 md:grid-cols-2">
          <p className="max-w-[65ch]">
            Packages that attackers are using now come first (from CISA&apos;s list). Next is the chance of an exploit attempt in the next 30 days (the EPSS score), then severity, then the number of flaws.
          </p>
          <ul className="grid content-start gap-1.5">
            <li><Tag tone="red" className="tag-number mr-2">1</Tag> Exploited now</li>
            <li><Tag tone="yellow" className="tag-number mr-2">2</Tag> High or critical severity</li>
            <li><Tag tone="manila" className="tag-number mr-2">3</Tag> Moderate or low severity</li>
            <li><Tag tone="green" className="tag-number mr-2">a1b2c3d</Tag> Fixed, with the commit that proved it</li>
          </ul>
        </div>
      </details>

      <Panel>
        {findings.length === 0 ? (
          repos.length === 0 ? (
            <EmptyState title="No repos yet">{can(user, "repo.add", { teamId: user.teamId }) ? <><Link href="/repos" className={linkStyle}>Add a repo</Link> to start its first scan.</> : "Ask your Manager to add a repo."}</EmptyState>
          ) : filtered ? (
            <EmptyState title="Nothing matches these filters"><Link href={isOpen ? "/" : "/?status=closed"} className={linkStyle}>Clear filters</Link></EmptyState>
          ) : isOpen ? (
            <EmptyState title="No known flaws matched in these lockfiles">This does not mean the code is safe.</EmptyState>
          ) : (
            <EmptyState title="Nothing closed yet">A finding closes when a rescan proves the fix is on the default branch.</EmptyState>
          )
        ) : rest.length === 0 ? (
          <EmptyState title="That is the only one">Nothing else is open here.</EmptyState>
        ) : (
          <table className="data-table queue-table">
            <thead>
              <tr>
                <th scope="col">{isOpen ? "Rank" : "Fixed"}</th>
                <th scope="col">Package and fix</th>
                <th scope="col">Exploited</th>
                <th scope="col" title="EPSS: estimated chance of an exploit attempt in the next 30 days">Chance</th>
                <th scope="col">Severity</th>
                <th scope="col">Flaws</th>
                <th scope="col">Owner</th>
              </tr>
            </thead>
            <tbody>
              {rest.map((f, i) => (
                <tr key={f.id}>
                  <td><Tag tone={tagTone(f)} className="tag-number text-lg leading-tight">{isOpen ? i + 2 : f.evidence_commit_sha?.slice(0, 7) ?? "Closed"}</Tag></td>
                  <td>
                    <Link href={`/findings/${f.id}`} className="text-base leading-snug font-semibold break-words underline-offset-4 hover:underline">{f.package}@{f.version}</Link>
                    {f.is_dev && <span className="ml-2 text-ink-muted">dev only</span>}
                    <p>{isOpen ? f.fix_hint : f.close_reason === "advisory_changed" ? "The advisory changed" : "Upgraded or removed"}</p>
                    {repos.length > 1 && <p className="text-ink-muted">{f.repo}</p>}
                  </td>
                  <td data-label="Exploited">{f.in_kev ? <strong className="text-red-text">Now</strong> : <span className="text-ink-muted">No report</span>}</td>
                  <td data-label="Chance"><Chance epss={f.max_epss} /></td>
                  <td data-label="Severity"><Severity rank={f.max_severity_rank} /></td>
                  <td data-label="Flaws" className="tabular-nums">{f.flaw_count}</td>
                  <td data-label="Owner">{isOpen ? actions(f) : f.assignee_name ?? <span className="text-ink-muted">No owner</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </Shell>
  );
}
