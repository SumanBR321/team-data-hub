"use client";

import { useRouter } from "next/navigation";

// A filter drop-down whose options are links: choosing one opens that address, so every filtered view can be shared.
export function NavSelect({ label, value, options }: { label: string; value: string; options: { value: string; label: string; href: string }[] }) {
  const router = useRouter();
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => router.push(options.find((o) => o.value === e.target.value)?.href ?? "/")}
      className={`min-h-9 max-w-56 rounded border px-2 text-sm ${value ? "border-enamel bg-enamel/10 font-semibold" : "border-field bg-surface"}`}
    >
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
