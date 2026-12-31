import type { Metadata } from "next";
import { HBars, WeekBars } from "@/components/Bars";
import { Shell } from "@/components/Shell";
import { Forbidden, PageTitle, Panel, SectionTitle, SEVERITY } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { orgStats, teamStats } from "@/services/org";

export const metadata: Metadata = { title: "Dashboard" };

// P6 Team dashboard (Manager) and P7 Org summary (Admin).
export default async function DashboardPage() {
  const user = await requireUser();
  if (user.role === "member") return <Shell user={user} current="/dashboard"><Forbidden /></Shell>;

  if (user.role === "admin") {
    const org = await orgStats(user);
    return (
      <Shell user={user} current="/dashboard">
        <PageTitle title="All teams">Select a team to open its fix queue.</PageTitle>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel className="p-5">
            <SectionTitle>Open findings by team</SectionTitle>
            <HBars bars={org.byTeam.map((t) => ({ label: t.team, value: t.open, highlight: t.exploited, href: `/?team=${t.team_id}` }))} />
          </Panel>
          <Panel>
            <div className="px-5 pt-5"><SectionTitle>Scans in the last 24 hours</SectionTitle></div>
            {org.scanHealth.length === 0 ? <p className="px-5 pb-5 text-ink-muted">No scans ran. Check that the scheduler is running.</p> : (
              <table className="data-table">
                <thead><tr><th scope="col">Organisation</th><th scope="col">Succeeded</th><th scope="col">Failed</th><th scope="col">Slowest 5%</th></tr></thead>
                <tbody>
                  {org.scanHealth.map((h) => (
                    <tr key={h.org}>
                      <td className="font-semibold">{h.org}</td>
                      <td data-label="Succeeded" className="tabular-nums">{h.succeeded_24h}</td>
                      <td data-label="Failed" className={`tabular-nums ${h.failed_24h ? "font-semibold text-red-text" : ""}`}>{h.failed_24h}</td>
                      <td data-label="Slowest 5%" className="tabular-nums">{h.p95_scan_ms ? `over ${(Number(h.p95_scan_ms) / 1000).toFixed(1)} s` : "Not measured"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      </Shell>
    );
  }

  const s = await teamStats(user);
  const days = s.summary.median_days_to_close;
  const facts = [
    { label: "Typical time to close", value: days === null ? "None closed yet" : `${Number(days).toFixed(1)} days` },
    { label: "Closed this month", value: s.summary.closed_this_month },
    { label: "Scans failed in 24 hours", value: s.scansFailed24h },
  ];
  return (
    <Shell user={user} current="/dashboard">
      <PageTitle title="Team dashboard">Select a severity to open the fix queue filtered to it.</PageTitle>
      <dl className="mb-8 flex flex-wrap gap-x-12 gap-y-4">
        {facts.map((f) => (
          <div key={f.label}><dt className="text-sm text-ink-muted">{f.label}</dt><dd className="text-2xl font-bold tabular-nums [font-stretch:85%]">{f.value}</dd></div>
        ))}
      </dl>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel className="p-5">
          <SectionTitle>Open findings by severity</SectionTitle>
          <HBars bars={s.bySeverity.map((b) => ({ label: SEVERITY[b.severity_rank], value: b.open, highlight: b.exploited, href: `/?severity=${SEVERITY[b.severity_rank].toLowerCase()}` }))} />
        </Panel>
        <Panel className="p-5">
          <SectionTitle>Opened and closed each week</SectionTitle>
          <WeekBars weeks={s.weekly} />
        </Panel>
      </div>
    </Shell>
  );
}
