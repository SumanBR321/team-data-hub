import type { Metadata } from "next";
import Link from "next/link";
import { FindingActions } from "@/components/FindingActions";
import { timelineText } from "@/components/activityText";
import { Shell } from "@/components/Shell";
import { BigTag, Chance, dateTime, day, EmptyState, link, Panel, SectionTitle, Severity, tagTone } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { HttpError } from "@/services/errors";
import { getFinding } from "@/services/findings";
import { can } from "@/services/permissions";
import { listUsers } from "@/services/users";

export const metadata: Metadata = { title: "Finding" };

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
        <Panel><EmptyState title="Finding not found">It may have been removed with its repo. <Link href="/" className={link}>Back to the fix queue</Link></EmptyState></Panel>
      </Shell>
    );
  }
  const people = (await listUsers(user, finding.team_id)).filter((p) => p.status !== "disabled").map((p) => ({ id: p.id, name: p.name }));
  const closed = finding.status === "closed";
  const sha: string | null = finding.evidence_commit_sha;
  return (
    <Shell user={user} current="/">
      <Link href="/" className={`${link} text-sm`}>Back to the fix queue</Link>
      <BigTag tone={tagTone(finding)} className={`mt-3 mb-8 ${closed ? "settle" : ""}`}>
        <h1 className="text-3xl leading-tight font-bold break-words sm:text-4xl">{finding.package}@{finding.version}</h1>
        <p className="mt-1.5 text-lg font-semibold">
          {closed ? (finding.close_reason === "advisory_changed" ? "Closed because the advisory changed" : "Fixed: upgraded or removed") : finding.fix_hint}
        </p>
        <p className="mt-2 max-w-[70ch]">
          In {finding.repo}{finding.is_dev && ", used only in development"}.{" "}
          {closed && sha
            ? <>Proven by commit <a className="font-semibold underline underline-offset-4" href={`https://github.com/${finding.repo}/commit/${sha}`} target="_blank" rel="noreferrer">{sha.slice(0, 7)}</a>.</>
            : finding.in_kev && "Attackers are using this now, according to CISA."}
        </p>
      </BigTag>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="order-last lg:order-none">
          <SectionTitle>{finding.flaws.length === 1 ? "1 known flaw" : `${finding.flaws.length} known flaws`}</SectionTitle>
          <Panel>
            <ul>
              {finding.flaws.map((v: { id: string; cve_id: string | null; summary: string | null; severity: string; in_kev: boolean; kev_date_added: string | null; epss: number | null; fixed_version: string | null }) => (
                <li key={v.id} className="border-b border-line px-5 py-4 last:border-0">
                  {/* Provider text is untrusted: rendered as plain text, never as HTML. */}
                  <p className="max-w-[70ch] font-semibold">{v.summary ?? v.id}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
                    <Severity rank={["UNKNOWN", "LOW", "MODERATE", "HIGH", "CRITICAL"].indexOf(v.severity)} />
                    <span className="inline-flex items-center gap-2" title="EPSS: estimated chance of an exploit attempt in the next 30 days"><Chance epss={v.epss} />{v.epss !== null && "chance"}</span>
                    {v.in_kev && <strong className="text-red-text">Exploited{v.kev_date_added && `, listed ${day(v.kev_date_added)}`}</strong>}
                    <span>{v.fixed_version ? `Fixed in ${v.fixed_version}` : "No fixed version published"}</span>
                  </div>
                  <p className="mt-1.5 text-sm">
                    <a href={`https://osv.dev/vulnerability/${encodeURIComponent(v.id)}`} target="_blank" rel="noreferrer" className={link}>{v.id}</a>
                    {v.cve_id && <span className="ml-4 text-ink-muted">{v.cve_id}</span>}
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
        <div className="space-y-8">
          <section>
            <SectionTitle>Owner</SectionTitle>
            {closed ? <p>{finding.assignee_name ?? "No owner"}</p> : (
              <FindingActions
                findingId={finding.id}
                name={`${finding.package}@${finding.version}`}
                assigneeId={finding.assignee_id}
                ownerName={finding.assignee_name}
                needsReassignment={finding.needs_reassignment}
                people={people}
                canAssign={can(user, "finding.assign", { teamId: finding.team_id })}
                canFixPushed={can(user, "finding.fix_pushed", { teamId: finding.team_id, assigneeId: finding.assignee_id })}
              />
            )}
            {!closed && <p className="mt-2 text-sm text-ink-muted">Nobody can close this by hand. It closes when a rescan proves the fix is on the default branch.</p>}
          </section>
          <section>
            <SectionTitle>History</SectionTitle>
            <ol className="space-y-3 border-l-2 border-line pl-4 text-sm">
              {finding.timeline.map((t: { at: string; action: string; actor: string; details: Record<string, string> | null }, i: number) => (
                <li key={i}><strong className="font-semibold">{t.actor}</strong> {timelineText(t.action, t.details)}<br /><span className="text-ink-muted">{dateTime(t.at)}</span></li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </Shell>
  );
}
