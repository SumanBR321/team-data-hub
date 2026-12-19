"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "./client";
import { button, input } from "./ui";

type Team = { id: number; name: string; org: string };

// P8 Invite card. A Manager can only invite Members into their own team; the server enforces it too.
export function InviteForm({ teams, roles }: { teams: Team[]; roles: ("admin" | "manager" | "member")[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", name: "", role: roles[roles.length - 1], teamId: teams[0]?.id ?? 0 });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.email.includes("@") || !form.name.trim()) return setMsg({ ok: false, text: "Enter an email and a display name" });
    setBusy(true);
    const r = await callApi("/api/users", "POST", { ...form, teamId: form.role === "admin" ? null : form.teamId });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: "Invited — they can now sign in with Google. No email is sent." });
    setForm({ ...form, email: "", name: "" });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
      <input className={input} placeholder="name@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-label="Email" />
      <input className={input} placeholder="Display name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Display name" />
      <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as typeof form.role })} aria-label="Role">
        {roles.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      {form.role !== "admin" && (
        <select className={input} value={form.teamId} onChange={(e) => setForm({ ...form, teamId: Number(e.target.value) })} aria-label="Team">
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.org})</option>)}
        </select>
      )}
      <button type="submit" className={button.primary} disabled={busy}>{busy ? "Inviting…" : "Send invite"}</button>
      {msg && <p aria-live="polite" className={`w-full text-xs ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p>}
    </form>
  );
}

// Admin-only row controls: change role, move team, deactivate / reactivate (D-25, D-41).
export function UserRowControls({ user, teams }: { user: { id: number; role: string; team_id: number | null; status: string }; teams: Team[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);

  async function change(body: Record<string, unknown>, confirmText: string) {
    if (!window.confirm(confirmText)) return;
    const r = await callApi<{ unassignedFindings: number }>(`/api/users/${user.id}`, "PATCH", body);
    if (!r.ok) return setMsg(r.error);
    setMsg(r.data.unassignedFindings ? `${r.data.unassignedFindings} open findings now need reassignment` : null);
    router.refresh();
  }
  const note = "Their open findings will be unassigned and flagged for the team's Manager.";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <select className="rounded border border-line bg-surface px-1 py-0.5 text-xs" value={user.role} aria-label="Change role"
          onChange={(e) => change({ role: e.target.value, ...(e.target.value !== "admin" && !user.team_id ? { teamId: teams[0]?.id } : {}) }, `Change role to ${e.target.value}? ${note}`)}>
          {["admin", "manager", "member"].map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        {user.role !== "admin" && (
          <select className="rounded border border-line bg-surface px-1 py-0.5 text-xs" value={user.team_id ?? ""} aria-label="Move team"
            onChange={(e) => change({ teamId: Number(e.target.value) }, `Move to another team? ${note}`)}>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        <button type="button" className="text-xs text-danger hover:underline"
          onClick={() => change({ status: user.status === "disabled" ? "active" : "disabled" }, user.status === "disabled" ? "Reactivate this person?" : `Deactivate this person? They can't sign in any more. ${note}`)}>
          {user.status === "disabled" ? "Reactivate" : "Deactivate"}
        </button>
      </div>
      {msg && <p className="text-xs text-[#7a5200]">{msg}</p>}
    </div>
  );
}

// Admin: create an organisation or a team.
export function OrgTeamForms({ orgs }: { orgs: { id: number; name: string }[] }) {
  const router = useRouter();
  const [org, setOrg] = useState("");
  const [team, setTeam] = useState({ name: "", orgId: orgs[0]?.id ?? 0 });
  const [msg, setMsg] = useState<string | null>(null);
  async function create(url: string, body: unknown) {
    const r = await callApi(url, "POST", body);
    setMsg(r.ok ? null : r.error);
    if (r.ok) router.refresh();
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <input className={input} placeholder="New organisation" value={org} onChange={(e) => setOrg(e.target.value)} aria-label="New organisation name" />
        <button type="button" className={button.secondary} onClick={() => org.trim() && create("/api/orgs", { name: org }).then(() => setOrg(""))}>Create organisation</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input className={input} placeholder="New team" value={team.name} onChange={(e) => setTeam({ ...team, name: e.target.value })} aria-label="New team name" />
        <select className={input} value={team.orgId} onChange={(e) => setTeam({ ...team, orgId: Number(e.target.value) })} aria-label="Organisation">
          {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <button type="button" className={button.secondary} onClick={() => team.name.trim() && create("/api/teams", team).then(() => setTeam({ ...team, name: "" }))}>Create team</button>
      </div>
      {msg && <p className="text-xs text-danger">{msg}</p>}
    </div>
  );
}
