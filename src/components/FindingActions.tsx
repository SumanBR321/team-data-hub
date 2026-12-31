"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { callApi } from "./client";
import { button } from "./ui";

type Person = { id: number; name: string | null };
type Outcome =
  | { outcome: "closed"; evidenceCommitSha: string }
  | { outcome: "still_vulnerable"; newVersion: string; fixHint: string }
  | { outcome: "not_merged"; message: string }
  | { outcome: "failed"; error: string };

// Owner and "Fix pushed" on the fix queue and finding page (ui-spec P3/P4).
// Only what the server says this person may do is a control; everyone else sees the owner as plain text.
export function FindingActions(props: {
  findingId: number;
  name: string;
  assigneeId: number | null;
  ownerName: string | null;
  needsReassignment: boolean;
  people: Person[];
  canAssign: boolean;
  canFixPushed: boolean;
  onTag?: boolean;
  inRow?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"assign" | "check" | null>(null);
  const [, startTransition] = useTransition();
  const [ownerId, showOwner] = useOptimistic(props.assigneeId); // the new choice shows while the server saves it
  const [message, setMessage] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);

  function assign(userId: number) {
    setBusy("assign");
    setMessage(null);
    startTransition(async () => {
      showOwner(userId);
      const r = await callApi(`/api/findings/${props.findingId}/assign`, "POST", { userId });
      startTransition(() => {
        setBusy(null);
        if (r.ok) router.refresh();
        else setMessage({ tone: "error", text: r.error });
      });
    });
  }

  async function fixPushed() {
    setBusy("check");
    setMessage(null);
    const r = await callApi<Outcome>(`/api/findings/${props.findingId}/fix-pushed`, "POST");
    setBusy(null);
    if (!r.ok) return setMessage({ tone: r.status === 429 ? "warn" : "error", text: r.error });
    const o = r.data;
    // A closed finding leaves the open list, so show the proof on its own page.
    if (o.outcome === "closed") {
      router.push(`/findings/${props.findingId}`);
      setMessage({ tone: "ok", text: `Closed. Proven by commit ${o.evidenceCommitSha.slice(0, 7)}` });
    } else if (o.outcome === "still_vulnerable") setMessage({ tone: "warn", text: `Upgrade pushed, but ${o.newVersion} is still vulnerable. ${o.fixHint}` });
    else if (o.outcome === "not_merged") setMessage({ tone: "warn", text: o.message });
    else setMessage({ tone: "error", text: `Scan failed: ${o.error}` });
    router.refresh();
  }

  const owner = props.ownerName ?? (props.needsReassignment ? "Needs a new owner" : "No owner");
  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {props.canAssign ? (
          <select
            aria-label={`Owner of ${props.name}`}
            className={`min-h-9 w-40 rounded border px-2 text-sm hover:border-ink disabled:opacity-60 ${props.needsReassignment ? "border-yellow-text bg-tag-yellow/30 font-semibold text-ink" : "border-field bg-surface text-ink"}`}
            value={ownerId ?? ""}
            disabled={busy !== null}
            onChange={(e) => e.target.value && assign(Number(e.target.value))}
          >
            {!props.assigneeId && <option value="">{owner}</option>}
            {props.assigneeId && !props.people.some((p) => p.id === props.assigneeId) && <option value={props.assigneeId}>{owner}</option>}
            {props.people.map((p) => (
              <option key={p.id} value={p.id}>{p.name ?? `User ${p.id}`}</option>
            ))}
          </select>
        ) : (
          <span className={props.ownerName ? "" : "opacity-75"}>{owner}</span>
        )}
        {props.canFixPushed && (
          <button type="button" onClick={fixPushed} disabled={busy !== null} title="Rescans the default branch and closes this finding if the fix is there" className={props.inRow ? `${button.quiet} max-lg:-ml-2` : button.secondary}>
            {busy === "check" ? "Rescanning…" : "Fix pushed"}
          </button>
        )}
      </div>
      <p aria-live="polite" className={message ? `max-w-80 rounded bg-surface py-0.5 text-sm font-medium ${props.onTag ? "px-2" : ""} ${message.tone === "ok" ? "text-green-text" : message.tone === "warn" ? "text-yellow-text" : "text-red-text"}` : "sr-only"}>
        {message?.text}
      </p>
    </div>
  );
}
