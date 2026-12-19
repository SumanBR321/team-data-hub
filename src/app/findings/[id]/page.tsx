import Link from "next/link";
import { FindingActions } from "@/components/FindingActions";
import { Shell } from "@/components/Shell";
import { Badge, Card, PageTitle, SeverityBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { HttpError } from "@/services/errors";
import { getFinding } from "@/services/findings";
import { can } from "@/services/permissions";
import { listUsers } from "@/services/users";

// P4 Finding detail: flaws, fix hint, owner, timeline, proof of fix.
export default async function FindingPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  let finding;
  try {
    finding = Number.isInteger(id) && id > 0 ? await getFinding(user, id) : null;
  } catch (err) {
    if (!(err instanceof HttpError && err.status === 404)) throw err;
  }
  if (!finding) {
    // Another team's finding looks exactly like a missing one (E8).
    return (
      <Shell user={user} current="/">
        <Card className="text-center"><p className="font-medium">Finding not found</p><Link href="/" className="text-sm text-primary">Back to the fix queue</Link></Card>
      </Shell>
    );
  }
  const people = (await listUsers(user, finding.team_id)).filter((p) => p.status !== "disabled").map((p) => ({ id: p.id, name: p.name }));
  return (
    <Shell user={user} current="/">
      <Link href="/" className="text-sm text-primary">← Fix queue</Link>
      <div className="mt-2">
        <PageTitle title={`${finding.package}@${finding.version}`} context={`${finding.repo} · ${finding.rank_reason}`} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Badge tone={finding.status === "open" ? "warning" : "success"}>{finding.status}</Badge>
        {finding.in_kev && <Badge tone="danger">Actively exploited</Badge>}
        {finding.is_dev && <Badge tone="neutral">dev</Badge>}
      </div>
      {finding.status === "closed" && (
        <div className="mb-4 rounded-lg border border-success bg-[#e3f6ec] px-4 py-2 text-sm text-[#00703a]">
          Proven fixed by commit <code>{finding.evidence_commit_sha?.slice(0, 12)}</code> ({finding.close_reason === "advisory_changed" ? "advisory changed" : "upgraded or removed"})
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <h2 className="mb-3 font-semibold">Flaws ({finding.flaws.length})</h2>
          <ul className="space-y-3">
            {finding.flaws.map((v: { id: string; cve_id: string | null; summary: string | null; severity: string; in_kev: boolean; kev_date_added: string | null; epss: number | null; fixed_version: string | null }) => (
              <li key={v.id} className="border-b border-line pb-3 last:border-0">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <a href={`https://osv.dev/vulnerability/${encodeURIComponent(v.id)}`} target="_blank" rel="noreferrer" className="font-medium text-primary">{v.id}</a>
                  {v.cve_id && <span className="text-ink-muted">{v.cve_id}</span>}
                  <SeverityBadge rank={["UNKNOWN", "LOW", "MODERATE", "HIGH", "CRITICAL"].indexOf(v.severity)} />
                  {v.in_kev && <Badge tone="danger">KEV {String(v.kev_date_added).slice(0, 10)}</Badge>}
                  {v.epss !== null && <Badge tone="info">EPSS {(v.epss * 100).toFixed(1)}%</Badge>}
                </div>
                {/* Provider text is untrusted: rendered as plain text, never as HTML. */}
                {v.summary && <p className="mt-1 text-sm text-ink-muted">{v.summary}</p>}
                <p className="mt-1 text-xs">Fixed in: {v.fixed_version ?? "no fixed version published"}</p>
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 font-semibold">Fix</h2>
            <p className="text-sm">{finding.fix_hint}</p>
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">Owner</h2>
            <p className="mb-2 text-sm">{finding.assignee_name ?? (finding.needs_reassignment ? "Needs reassignment" : "Nobody yet")}</p>
            {finding.status === "open" && (
              <FindingActions
                findingId={finding.id}
                assigneeId={finding.assignee_id}
                people={people}
                canAssign={can(user, "finding.assign", { teamId: finding.team_id })}
                canFixPushed={can(user, "finding.fix_pushed", { teamId: finding.team_id, assigneeId: finding.assignee_id })}
              />
            )}
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">Timeline</h2>
            <ol className="space-y-2 text-xs">
              {finding.timeline.map((t: { at: string; action: string; actor: string }, i: number) => (
                <li key={i}><span className="text-ink-muted">{new Date(t.at).toLocaleString()}</span> · {t.actor} · {t.action.replace("finding.", "").replaceAll("_", " ")}</li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
