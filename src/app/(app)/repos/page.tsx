import type { Metadata } from "next";
import Link from "next/link";
import { KeepFresh } from "@/components/KeepFresh";
import { RepoRowActions, AddRepoForm } from "@/components/RepoForms";
import { Shell } from "@/components/Shell";
import { EmptyState, link, PageTitle, Panel, SectionTitle, Status, timeAgo } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listTeams } from "@/services/org";
import { can } from "@/services/permissions";
import { listRepos } from "@/services/repos";

export const metadata: Metadata = { title: "Repos" };

// P5 Repos: add (Manager/Admin), list with last scan, refresh and remove. Members see it read-only.
export default async function ReposPage() {
  const user = await requireUser();
  const repos = await listRepos(user);
  const canAdd = can(user, "repo.add", { teamId: user.teamId });
  const teams = user.role === "admin" ? await listTeams(user) : null;
  return (
    <Shell user={user} current="/repos">
      <PageTitle title="Repos">Every repo is rescanned daily at 02:00 IST. Add public GitHub repos that have an npm package-lock.json, version 2 or 3.</PageTitle>
      {canAdd && (
        <div className="mb-8">
          <SectionTitle>Add a repo</SectionTitle>
          <AddRepoForm teams={teams} />
        </div>
      )}
      <KeepFresh active={repos.some((r) => r.last_scan_status === "running" || !r.last_scan_status)} />
      <Panel>
        {repos.length === 0 ? (
          <EmptyState title="No repos yet">{canAdd ? "Add the first one above. Its scan starts straight away." : "Ask your Manager to add a repo."}</EmptyState>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Repo</th>{user.role === "admin" && <th scope="col">Team</th>}
                <th scope="col">Last scan</th><th scope="col">Open findings</th><th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {repos.map((r) => (
                <tr key={r.id}>
                  <td>
                    <a href={`https://github.com/${r.owner}/${r.name}`} target="_blank" rel="noreferrer" className="text-base font-semibold break-words underline-offset-4 hover:underline">{r.owner}/{r.name}</a>
                    {r.last_scan_status === "failed" && <p className="mt-0.5 max-w-[60ch] text-red-text">The last scan failed: {r.last_scan_error}. Findings are unchanged.</p>}
                  </td>
                  {user.role === "admin" && <td data-label="Team">{r.team}</td>}
                  <td data-label="Last scan">
                    <div>
                      <Status tone={r.last_scan_status === "succeeded" ? "green" : r.last_scan_status === "failed" ? "red" : r.last_scan_status ? "yellow" : "none"}>
                        {r.last_scan_status === "succeeded" ? "Succeeded" : r.last_scan_status === "failed" ? "Failed" : r.last_scan_status ? "Running" : "Not scanned"}
                      </Status>
                      {r.last_scan_at && <p className="text-ink-muted">{timeAgo(r.last_scan_at)}{r.last_scan_ms ? `, took ${(Number(r.last_scan_ms) / 1000).toFixed(1)} s` : ""}</p>}
                    </div>
                  </td>
                  <td data-label="Open findings" className="tabular-nums">
                    {r.open_findings > 0 ? <Link href={`/?repo=${r.id}`} className={`${link} text-base`}>{r.open_findings}</Link> : r.last_scan_status === "succeeded" ? 0 : <span className="text-ink-muted">Unknown</span>}
                  </td>
                  <td>{can(user, "repo.scan", { teamId: r.team_id }) && <RepoRowActions repoId={r.id} repoName={`${r.owner}/${r.name}`} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </Shell>
  );
}
