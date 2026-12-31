"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

// A filter drop-down whose options are links: choosing one opens that address, so every filtered view can be shared.
// The choice shows at once, and the control fades until the new list arrives.
export function NavSelect({ label, value, options }: { label: string; value: string; options: { value: string; label: string; href: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shown, show] = useOptimistic(value);
  return (
    <select
      aria-label={label}
      aria-busy={pending}
      value={shown}
      onChange={(e) => {
        const next = e.target.value;
        startTransition(() => {
          show(next);
          router.push(options.find((o) => o.value === next)?.href ?? "/");
        });
      }}
      className={`min-h-9 max-w-full rounded border px-2 text-sm transition-opacity hover:border-ink sm:max-w-56 ${pending ? "opacity-60" : ""} ${shown ? "border-enamel bg-enamel/10 font-semibold" : "border-field bg-surface"}`}
    >
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
