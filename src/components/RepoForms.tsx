"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "./client";
import { button, Field, input } from "./ui";
import { useConfirm } from "./useConfirm";

// P5 Add repo form (Manager/Admin). Errors from the server are shown inline (bad URL, duplicate, …).
export function AddRepoForm({ teams }: { teams: { id: number; name: string }[] | null }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [teamId, setTeamId] = useState<number | "">(teams?.[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return setMsg({ ok: false, text: "Enter a GitHub repo address first." });
    setBusy(true);
    const r = await callApi("/api/repos", "POST", { url, ...(teams ? { teamId: teamId || undefined } : {}) });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setUrl("");
    setMsg({ ok: true, text: "Repo added. Its first scan takes about half a minute; reload this page to see the result." });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <Field label="GitHub address" className="min-w-0 flex-[1_1_18rem]">
        <input className={input} placeholder="https://github.com/owner/repo" value={url} onChange={(e) => { setUrl(e.target.value); setMsg(null); }} />
      </Field>
      {teams && (
        <Field label="Team" className="w-44">
          <select className={input} value={teamId} onChange={(e) => setTeamId(Number(e.target.value))}>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
      )}
      <button type="submit" className={button.primary} disabled={busy}>{busy ? "Adding…" : "Add repo"}</button>
      <p aria-live="polite" className={msg ? `w-full text-sm font-medium ${msg.ok ? "text-green-text" : "text-red-text"}` : "sr-only"}>{msg?.text}</p>
    </form>
  );
}

// Rescan (rate-limited) and Remove (with confirmation) for one repo row.
export function RepoRowActions({ repoId, repoName }: { repoId: number; repoName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"scan" | "remove" | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);

  const [ask, dialog] = useConfirm();

  async function refresh() {
    setBusy("scan");
    setMsg(null);
    const r = await callApi<{ status: string; findings?: number; error?: string }>(`/api/repos/${repoId}/scan`, "POST");
    setBusy(null);
    if (!r.ok) setMsg({ tone: r.status === 429 ? "warn" : "error", text: r.error });
    else setMsg(r.data.status === "succeeded" ? { tone: "ok", text: `Rescanned: ${r.data.findings} findings` } : { tone: "error", text: `Scan failed: ${r.data.error}` });
    router.refresh();
  }

  async function remove() {
    if (!(await ask({ title: `Remove ${repoName}?`, body: "This also deletes its findings for the team. The repo on GitHub is not touched.", action: "Remove repo", danger: true }))) return;
    setBusy("remove");
    const r = await callApi(`/api/repos/${repoId}`, "DELETE");
    setBusy(null);
    if (!r.ok) setMsg({ tone: "error", text: r.error });
    router.refresh();
  }

  return (
    <div>
      <div className="flex gap-2">
        <button type="button" className={button.secondary} onClick={refresh} disabled={busy !== null}>{busy === "scan" ? "Rescanning…" : "Rescan"}</button>
        <button type="button" className="min-h-9 px-2 text-sm font-medium text-red-text underline-offset-4 hover:underline disabled:opacity-60" onClick={remove} disabled={busy !== null}>{busy === "remove" ? "Removing…" : "Remove"}</button>
      </div>
      <p aria-live="polite" className={msg ? `mt-1 max-w-72 text-sm font-medium ${msg.tone === "ok" ? "text-green-text" : msg.tone === "warn" ? "text-yellow-text" : "text-red-text"}` : "sr-only"}>{msg?.text}</p>
      {dialog}
    </div>
  );
}
