import { Shell } from "@/components/Shell";
import { Badge, Card, Forbidden, PageTitle, timeAgo } from "@/components/ui";
import { InviteForm, OrgTeamForms, UserRowControls } from "@/components/UserForms";
import { requireUser } from "@/lib/auth";
import { listOrgs, listTeams } from "@/services/org";
import { listUsers } from "@/services/users";

// P8 Users: invite, list (emails per D-34), Admin controls, organisations & teams.
export default async function UsersPage() {
  const user = await requireUser();
  if (user.role === "member") return <Shell user={user} current="/users"><Forbidden /></Shell>;
  const [people, teams, orgs] = await Promise.all([listUsers(user), listTeams(user), user.role === "admin" ? listOrgs(user) : Promise.resolve([])]);
  const isAdmin = user.role === "admin";
  return (
    <Shell user={user} current="/users">
      <PageTitle title="Users" context={isAdmin ? "Everyone in every organisation" : "Your team"} />
      <Card className="mb-4">
        <h2 className="mb-2 font-semibold">Invite</h2>
        <InviteForm teams={teams} roles={isAdmin ? ["admin", "manager", "member"] : ["member"]} />
      </Card>
      <Card className="mb-4 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-ink-muted">
            <tr className="border-b border-line"><th className="px-3 py-2">Name</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Team</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Last sign-in</th>{isAdmin && <th className="px-3 py-2">Change</th>}</tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className="border-b border-line align-top last:border-0">
                <td className="px-3 py-2 font-medium">{p.name}</td>
                <td className="px-3 py-2 text-ink-muted">{p.email ?? "hidden"}</td>
                <td className="px-3 py-2"><Badge tone="primary">{p.role}</Badge></td>
                <td className="px-3 py-2">{p.team ?? "all"}</td>
                <td className="px-3 py-2"><Badge tone={p.status === "active" ? "success" : p.status === "disabled" ? "danger" : "warning"}>{p.status}</Badge></td>
                <td className="px-3 py-2 text-xs text-ink-muted">{timeAgo(p.last_login_at)}</td>
                {isAdmin && <td className="px-3 py-2">{p.id !== user.id ? <UserRowControls user={p} teams={teams} /> : <span className="text-xs text-ink-muted">you</span>}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {isAdmin && (
        <Card>
          <h2 className="mb-2 font-semibold">Organisations &amp; teams</h2>
          <ul className="mb-3 text-sm">
            {orgs.map((o) => <li key={o.id}><strong>{o.name}</strong>: {teams.filter((t) => t.org_id === o.id).map((t) => t.name).join(", ") || "no teams yet"}</li>)}
          </ul>
          <OrgTeamForms orgs={orgs} />
        </Card>
      )}
    </Shell>
  );
}
