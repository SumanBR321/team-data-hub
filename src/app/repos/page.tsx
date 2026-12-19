import { RepoRowActions, AddRepoForm } from "@/components/RepoForms";
import { Shell } from "@/components/Shell";
import { Badge, Card, EmptyState, PageTitle, timeAgo } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listTeams } from "@/services/org";
import { can } from "@/services/permissions";
import { listRepos } from "@/services/repos";

// P5 Repos: add (Manager/Admin), list with last scan, refresh and remove. Members see it read-only.
export default async function ReposPage() {
  const user = await requireUser();
  const repos = await listRepos(user);
  const canAdd = can(user, "repo.add", { teamId: user.teamId });
  const teams = user.role === "admin" ? await listTeams(user) : null;
  return (
    <Shell user={user} current="/repos">
      <PageTitle title="Repos" context="Public GitHub repos with an npm package-lock.json (v2/v3). The daily scan runs at 02:00 IST." />
      {canAdd && (
        <Card className="mb-4">
          <h2 className="mb-2 font-semibold">Add repo</h2>
          <AddRepoForm teams={teams} />
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        {repos.length === 0 ? (
          <EmptyState title="No repos yet">{canAdd ? "Add one above." : "Ask your Manager to add a repo."}</EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-ink-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2">Repo</th>{user.role === "admin" && <th className="px-3 py-2">Team</th>}
                <th className="px-3 py-2">Last scan</th><th className="px-3 py-2">Open findings</th><th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {repos.map((r) => (
                <tr key={r.id} className="border-b border-line align-top last:border-0">
                  <td className="px-3 py-2">
                    <a href={`https://github.com/${r.owner}/${r.name}`} target="_blank" rel="noreferrer" className="font-medium hover:text-primary">{r.owner}/{r.name}</a>
                    {r.last_scan_status === "failed" && <p className="mt-1 text-xs text-danger">Last scan failed: {r.last_scan_error} — findings unchanged</p>}
                  </td>
                  {user.role === "admin" && <td className="px-3 py-2 text-ink-muted">{r.team}</td>}
                  <td className="px-3 py-2 text-xs">
                    {r.last_scan_status ? <Badge tone={r.last_scan_status === "succeeded" ? "success" : r.last_scan_status === "failed" ? "danger" : "info"}>{r.last_scan_status}</Badge> : <Badge tone="neutral">not scanned</Badge>}
                    <span className="ml-2 text-ink-muted">{timeAgo(r.last_scan_at)}{r.last_scan_ms ? ` · ${(Number(r.last_scan_ms) / 1000).toFixed(1)} s` : ""}</span>
                  </td>
                  <td className="px-3 py-2 tabular-nums">{r.open_findings}</td>
                  <td className="px-3 py-2">{can(user, "repo.scan", { teamId: r.team_id }) && <RepoRowActions repoId={r.id} repoName={`${r.owner}/${r.name}`} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </Shell>
  );
}
