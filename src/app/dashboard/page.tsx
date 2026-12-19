import { HBars, WeekBars } from "@/components/Bars";
import { Shell } from "@/components/Shell";
import { Card, Forbidden, PageTitle, SEVERITY, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { orgStats, teamStats } from "@/services/org";

// P6 Team dashboard (Manager) and P7 Org summary (Admin).
export default async function DashboardPage() {
  const user = await requireUser();
  if (user.role === "member") return <Shell user={user} current="/dashboard"><Forbidden /></Shell>;

  if (user.role === "admin") {
    const org = await orgStats(user);
    return (
      <Shell user={user} current="/dashboard">
        <PageTitle title="Organisation summary" context="Open findings by team — click a bar to open that team's fix queue" />
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h2 className="mb-3 font-semibold">Open findings by team</h2>
            <HBars bars={org.byTeam.map((t) => ({ label: `${t.team} (${t.org})`, value: t.open, highlight: t.exploited, href: `/?team=${t.team_id}` }))} />
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">Scan health — last 24 h</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-muted"><tr><th className="py-1">Organisation</th><th>Succeeded</th><th>Failed</th><th>p95 scan time</th></tr></thead>
              <tbody>
                {org.scanHealth.map((h) => (
                  <tr key={h.org} className="border-t border-line"><td className="py-1">{h.org}</td><td>{h.succeeded_24h}</td><td className={h.failed_24h ? "text-danger" : ""}>{h.failed_24h}</td><td>{h.p95_scan_ms ? `${(Number(h.p95_scan_ms) / 1000).toFixed(1)} s` : "—"}</td></tr>
                ))}
                {org.scanHealth.length === 0 && <tr><td colSpan={4} className="py-2 text-ink-muted">No scans in the last 24 hours.</td></tr>}
              </tbody>
            </table>
          </Card>
        </div>
      </Shell>
    );
  }

  const s = await teamStats(user);
  return (
    <Shell user={user} current="/dashboard">
      <PageTitle title="Team dashboard" context="Click a bar to open the fix queue filtered to that severity" />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Median days to close" value={s.summary.median_days_to_close ? Number(s.summary.median_days_to_close).toFixed(1) : "—"} />
        <StatCard label="Closed this month" value={s.summary.closed_this_month} tone="success" />
        <StatCard label="Scans failed (24 h)" value={s.scansFailed24h} tone={s.scansFailed24h ? "danger" : undefined} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Open findings by severity</h2>
          <HBars bars={s.bySeverity.map((b) => ({ label: SEVERITY[b.severity_rank], value: b.open, highlight: b.exploited, href: `/?severity=${SEVERITY[b.severity_rank].toLowerCase()}` }))} />
        </Card>
        <Card>
          <h2 className="mb-1 font-semibold">Opened vs closed per week</h2>
          <p className="mb-3 text-xs text-ink-muted"><span className="text-[#b07a10]">■</span> opened · <span className="text-success">■</span> closed</p>
          <WeekBars weeks={s.weekly} />
        </Card>
      </div>
    </Shell>
  );
}
