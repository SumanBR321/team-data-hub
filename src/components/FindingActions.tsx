"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "./client";

type Person = { id: number; name: string | null };
type Outcome =
  | { outcome: "closed"; evidenceCommitSha: string }
  | { outcome: "still_vulnerable"; newVersion: string; fixHint: string }
  | { outcome: "not_merged"; message: string }
  | { outcome: "failed"; error: string };

// Row actions on the fix queue and finding page (ui-spec P3/P4): Assign ▾ and "Fix pushed — re-check".
// Only the actions the server says this person may use are rendered (403s are not "hidden", they're absent).
export function FindingActions(props: { findingId: number; assigneeId: number | null; people: Person[]; canAssign: boolean; canFixPushed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"assign" | "check" | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);

  async function assign(userId: number) {
    setBusy("assign");
    const r = await callApi(`/api/findings/${props.findingId}/assign`, "POST", { userId });
    setBusy(null);
    if (!r.ok) setMessage({ tone: "error", text: r.error });
    else router.refresh();
  }

  async function fixPushed() {
    setBusy("check");
    setMessage(null);
    const r = await callApi<Outcome>(`/api/findings/${props.findingId}/fix-pushed`, "POST");
    setBusy(null);
    if (!r.ok) return setMessage({ tone: r.status === 429 ? "warn" : "error", text: r.error });
    const o = r.data;
    if (o.outcome === "closed") setMessage({ tone: "ok", text: `Closed — proven by commit ${o.evidenceCommitSha.slice(0, 7)}` });
    else if (o.outcome === "still_vulnerable") setMessage({ tone: "warn", text: `Upgrade pushed, but ${o.newVersion} is still vulnerable — ${o.fixHint}` });
    else if (o.outcome === "not_merged") setMessage({ tone: "warn", text: o.message });
    else setMessage({ tone: "error", text: `Scan failed: ${o.error}` });
    router.refresh();
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {props.canAssign && (
          <select
            aria-label="Assign owner"
            className="rounded-lg border border-line bg-surface px-2 py-1 text-xs"
            value={props.assigneeId ?? ""}
            disabled={busy !== null}
            onChange={(e) => e.target.value && assign(Number(e.target.value))}
          >
            <option value="">{props.assigneeId ? "Reassign…" : "Assign…"}</option>
            {props.people.map((p) => (
              <option key={p.id} value={p.id}>{p.name ?? `User ${p.id}`}</option>
            ))}
          </select>
        )}
        {props.canFixPushed && (
          <button type="button" onClick={fixPushed} disabled={busy !== null} className="rounded-lg border border-line bg-surface px-2 py-1 text-xs hover:bg-surface-tint disabled:opacity-60">
            {busy === "check" ? "Checking…" : "Fix pushed — re-check"}
          </button>
        )}
      </div>
      <p aria-live="polite" className={`text-xs ${message?.tone === "ok" ? "text-success" : message?.tone === "warn" ? "text-[#7a5200]" : "text-danger"}`}>
        {message?.text}
      </p>
    </div>
  );
}
