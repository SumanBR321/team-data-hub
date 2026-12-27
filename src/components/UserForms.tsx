"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "./client";
import { button, Field, input } from "./ui";
import { useConfirm } from "./useConfirm";

const roleName = (r: string) => r[0].toUpperCase() + r.slice(1);

type Team = { id: number; name: string; org: string };

// P8 Invite card. A Manager can only invite Members into their own team; the server enforces it too.
export function InviteForm({ teams, roles }: { teams: Team[]; roles: ("admin" | "manager" | "member")[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", name: "", role: roles[roles.length - 1], teamId: teams[0]?.id ?? 0 });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.email.includes("@") || !form.name.trim()) return setMsg({ ok: false, text: "Enter an email address and a name." });
    setBusy(true);
    const r = await callApi("/api/users", "POST", { ...form, teamId: form.role === "admin" ? null : form.teamId });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: "Invited. No email is sent, so tell them they can now sign in with Google." });
    setForm({ ...form, email: "", name: "" });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <Field label="Google email" className="flex-[1_1_14rem]">
        <input type="email" className={input} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </Field>
      <Field label="Name" className="flex-[1_1_10rem]">
        <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </Field>
      <Field label="Role" className="w-32">
        <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as typeof form.role })}>
          {roles.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
        </select>
      </Field>
      {form.role !== "admin" && (
        <Field label="Team" className="w-48">
          <select className={input} value={form.teamId} onChange={(e) => setForm({ ...form, teamId: Number(e.target.value) })}>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.org})</option>)}
          </select>
        </Field>
      )}
      <button type="submit" className={button.primary} disabled={busy}>{busy ? "Inviting…" : "Invite"}</button>
      <p aria-live="polite" className={msg ? `w-full text-sm font-medium ${msg.ok ? "text-green-text" : "text-red-text"}` : "sr-only"}>{msg?.text}</p>
    </form>
  );
}

// Admin-only row controls: change role, move team, deactivate / reactivate (D-25, D-41).
export function UserRowControls({ user, teams }: { user: { id: number; name: string | null; role: string; team_id: number | null; status: string }; teams: Team[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);

  const [ask, dialog] = useConfirm();
  const note = "Their open findings lose their owner and are flagged for the team's Manager.";

  async function change(body: Record<string, unknown>, question: Parameters<typeof ask>[0]) {
    if (!(await ask(question))) return;
    const r = await callApi<{ unassignedFindings: number }>(`/api/users/${user.id}`, "PATCH", body);
    if (!r.ok) return setMsg(r.error);
    setMsg(r.data.unassignedFindings ? `${r.data.unassignedFindings} open findings now need a new owner` : null);
    router.refresh();
  }
  const select = "min-h-9 rounded border border-field bg-surface px-2 text-sm";
  const off = user.status === "disabled";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <select className={select} value={user.role} aria-label={`Role of ${user.name}`}
          onChange={(e) => change({ role: e.target.value, ...(e.target.value !== "admin" && !user.team_id ? { teamId: teams[0]?.id } : {}) }, { title: `Make ${user.name} ${e.target.value === "admin" ? "an" : "a"} ${roleName(e.target.value)}?`, body: note, action: "Change role" })}>
          {["admin", "manager", "member"].map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
        </select>
        {user.role !== "admin" && (
          <select className={select} value={user.team_id ?? ""} aria-label={`Team of ${user.name}`}
            onChange={(e) => change({ teamId: Number(e.target.value) }, { title: `Move ${user.name} to ${teams.find((t) => t.id === Number(e.target.value))?.name}?`, body: note, action: "Move" })}>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        <button type="button" className={`min-h-9 px-2 text-sm font-medium underline-offset-4 hover:underline ${off ? "text-link" : "text-red-text"}`}
          onClick={() => change({ status: off ? "active" : "disabled" }, off
            ? { title: `Reactivate ${user.name}?`, body: "They can sign in again with the same role and team.", action: "Reactivate" }
            : { title: `Deactivate ${user.name}?`, body: `They can no longer sign in. ${note}`, action: "Deactivate", danger: true })}>
          {off ? "Reactivate" : "Deactivate"}
        </button>
      </div>
      <p aria-live="polite" className={msg ? "mt-1 text-sm font-medium text-yellow-text" : "sr-only"}>{msg}</p>
      {dialog}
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
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex items-end gap-2">
        <Field label="New organisation" className="flex-1">
          <input className={input} value={org} onChange={(e) => setOrg(e.target.value)} />
        </Field>
        <button type="button" className={button.secondary} onClick={() => org.trim() && create("/api/orgs", { name: org }).then(() => setOrg(""))}>Create organisation</button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="New team" className="flex-[1_1_8rem]">
          <input className={input} value={team.name} onChange={(e) => setTeam({ ...team, name: e.target.value })} />
        </Field>
        <Field label="In" className="flex-[1_1_8rem]">
          <select className={input} value={team.orgId} onChange={(e) => setTeam({ ...team, orgId: Number(e.target.value) })}>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </Field>
        <button type="button" className={button.secondary} onClick={() => team.name.trim() && create("/api/teams", team).then(() => setTeam({ ...team, name: "" }))}>Create team</button>
      </div>
      <p aria-live="polite" className={msg ? "text-sm font-medium text-red-text" : "sr-only"}>{msg}</p>
    </div>
  );
}
