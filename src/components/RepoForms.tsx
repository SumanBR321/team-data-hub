"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "./client";
import { button, input } from "./ui";

// P5 Add repo card (Manager/Admin). Errors from the server are shown inline (bad URL, duplicate, …).
export function AddRepoForm({ teams }: { teams: { id: number; name: string }[] | null }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [teamId, setTeamId] = useState<number | "">(teams?.[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return setMsg({ ok: false, text: "Enter a repo URL first" });
    setBusy(true);
    const r = await callApi("/api/repos", "POST", { url, ...(teams ? { teamId: teamId || undefined } : {}) });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setUrl("");
    setMsg({ ok: true, text: "Added — the first scan is running and takes about half a minute." });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
      <input className={`${input} min-w-72 flex-1`} placeholder="https://github.com/owner/repo" value={url} onChange={(e) => { setUrl(e.target.value); setMsg(null); }} aria-label="Repo URL" />
      {teams && (
        <select className={input} value={teamId} onChange={(e) => setTeamId(Number(e.target.value))} aria-label="Team">
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      )}
      <button type="submit" className={button.primary} disabled={busy}>{busy ? "Adding…" : "Add"}</button>
      {msg && <p aria-live="polite" className={`w-full text-xs ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p>}
    </form>
  );
}

// Refresh (rate-limited) and Remove (with confirmation) for one repo row.
export function RepoRowActions({ repoId, repoName }: { repoId: number; repoName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"scan" | "remove" | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);

  async function refresh() {
    setBusy("scan");
    setMsg(null);
    const r = await callApi<{ status: string; findings?: number; error?: string }>(`/api/repos/${repoId}/scan`, "POST");
    setBusy(null);
    if (!r.ok) setMsg({ tone: r.status === 429 ? "warn" : "error", text: r.error });
    else setMsg(r.data.status === "succeeded" ? { tone: "ok", text: `Scanned: ${r.data.findings} findings` } : { tone: "error", text: `Scan failed: ${r.data.error}` });
    router.refresh();
  }

  async function remove() {
    if (!window.confirm(`Remove ${repoName}? This deletes its findings for your team.`)) return;
    setBusy("remove");
    const r = await callApi(`/api/repos/${repoId}`, "DELETE");
    setBusy(null);
    if (!r.ok) setMsg({ tone: "error", text: r.error });
    router.refresh();
  }

  return (
    <div>
      <div className="flex gap-2">
        <button type="button" className={button.secondary} onClick={refresh} disabled={busy !== null}>{busy === "scan" ? "Checking…" : "Refresh"}</button>
        <button type="button" className={button.danger} onClick={remove} disabled={busy !== null}>Remove</button>
      </div>
      {msg && <p aria-live="polite" className={`mt-1 text-xs ${msg.tone === "ok" ? "text-success" : msg.tone === "warn" ? "text-[#7a5200]" : "text-danger"}`}>{msg.text}</p>}
    </div>
  );
}
