import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { Forbidden, PageTitle, Panel, SectionTitle, Status, timeAgo } from "@/components/ui";
import { InviteForm, OrgTeamForms, UserRowControls } from "@/components/UserForms";
import { requireUser } from "@/lib/auth";
import { listOrgs, listTeams } from "@/services/org";
import { listUsers } from "@/services/users";

const roleName = (r: string) => r[0].toUpperCase() + r.slice(1);

export const metadata: Metadata = { title: "People" };

// P8 People: invite, list (emails per D-34), Admin controls, organisations & teams.
export default async function UsersPage() {
  const user = await requireUser();
  if (user.role === "member") return <Shell user={user} current="/users"><Forbidden /></Shell>;
  const [people, teams, orgs] = await Promise.all([listUsers(user), listTeams(user), user.role === "admin" ? listOrgs(user) : Promise.resolve([])]);
  const isAdmin = user.role === "admin";
  return (
    <Shell user={user} current="/users">
      <PageTitle title="People">{isAdmin ? "Everyone in every organisation." : "Everyone in your team."} Access is by invitation only.</PageTitle>
      <div className="mb-8">
        <SectionTitle>Invite someone</SectionTitle>
        <InviteForm teams={teams} roles={isAdmin ? ["admin", "manager", "member"] : ["member"]} />
      </div>
      <Panel>
        <table className="data-table">
          <thead>
            <tr><th scope="col">Name</th>{!isAdmin && <th scope="col">Role</th>}{!isAdmin && <th scope="col">Team</th>}<th scope="col">Status</th><th scope="col">Last sign-in</th>{isAdmin && <th scope="col">Role and team</th>}</tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td><span className="text-base font-semibold">{p.name}</span><p className="break-all text-ink-muted">{p.email ?? "Email hidden"}</p></td>
                {!isAdmin && <td data-label="Role">{roleName(p.role)}</td>}
                {!isAdmin && <td data-label="Team">{p.team ?? "All teams"}</td>}
                <td data-label="Status"><Status tone={p.status === "active" ? "green" : p.status === "disabled" ? "red" : "yellow"}>{p.status === "active" ? "Active" : p.status === "disabled" ? "Deactivated" : "Invited"}</Status></td>
                <td data-label="Last sign-in">{timeAgo(p.last_login_at)}</td>
                {isAdmin && <td>{p.id !== user.id ? <UserRowControls user={p} teams={teams} /> : `${roleName(p.role)} (you)`}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      {isAdmin && (
        <section className="mt-10">
          <SectionTitle>Organisations and teams</SectionTitle>
          <dl className="mb-5 grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {orgs.map((o) => <div key={o.id}><dt className="font-semibold">{o.name}</dt><dd className="text-ink-muted">{teams.filter((t) => t.org_id === o.id).map((t) => t.name).join(", ") || "No teams yet"}</dd></div>)}
          </dl>
          <OrgTeamForms orgs={orgs} />
        </section>
      )}
    </Shell>
  );
}
