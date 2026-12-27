"use client";

import { useRef, useState, type ReactNode } from "react";
import { button } from "./ui";

type Question = { title: string; body: string; action: string; danger?: boolean };

// A confirmation dialog on the browser's own <dialog> (it handles focus and Esc).
// const [ask, dialog] = useConfirm();  →  if (await ask({...})) doIt();   and render {dialog}
export function useConfirm(): [(q: Question) => Promise<boolean>, ReactNode] {
  const ref = useRef<HTMLDialogElement>(null);
  const answer = useRef<(yes: boolean) => void>(undefined);
  const [q, setQ] = useState<Question | null>(null);

  const ask = (question: Question) =>
    new Promise<boolean>((resolve) => {
      answer.current = resolve;
      setQ(question);
      if (ref.current) ref.current.returnValue = "";
      ref.current?.showModal();
    });

  const dialog = (
    <dialog
      ref={ref}
      onClose={(e) => answer.current?.(e.currentTarget.returnValue === "yes")}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-md bg-surface p-6 text-left text-ink backdrop:bg-enamel-deep/60"
    >
      <h2 className="text-lg font-bold">{q?.title}</h2>
      <p className="mt-2 text-sm whitespace-normal text-ink-muted">{q?.body}</p>
      <form method="dialog" className="mt-5 flex justify-end gap-2">
        <button value="" className={button.secondary}>Cancel</button>
        <button value="yes" className={q?.danger ? button.danger : button.primary}>{q?.action}</button>
      </form>
    </dialog>
  );
  return [ask, dialog];
}
