import Link from "next/link";

// Interactive bar charts in plain HTML/CSS (D-32): hover shows the exact numbers (title + visible label),
// clicking a bar opens the fix queue filtered to it. Exploited part of a bar is drawn in danger red.
export type Bar = { label: string; value: number; highlight?: number; href?: string };

export function HBars({ bars, unit = "open" }: { bars: Bar[]; unit?: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <ul className="space-y-2" role="list">
      {bars.map((b) => {
        const row = (
          <div className="group flex items-center gap-3" title={`${b.label}: ${b.value} ${unit}${b.highlight ? `, ${b.highlight} actively exploited` : ""}`}>
            <span className="w-28 shrink-0 truncate text-xs text-ink-muted">{b.label}</span>
            <div className="relative h-5 flex-1 rounded bg-canvas">
              <div className="absolute inset-y-0 left-0 rounded bg-primary/80 group-hover:bg-primary" style={{ width: `${(b.value / max) * 100}%` }} />
              {!!b.highlight && <div className="absolute inset-y-0 left-0 rounded bg-danger" style={{ width: `${(b.highlight / max) * 100}%` }} />}
            </div>
            <span className="w-28 text-right text-xs tabular-nums">{b.value}{b.highlight ? ` (${b.highlight} exploited)` : ""}</span>
          </div>
        );
        return <li key={b.label}>{b.href ? <Link href={b.href} className="block rounded hover:bg-surface-tint">{row}</Link> : row}</li>;
      })}
    </ul>
  );
}

export function WeekBars({ weeks }: { weeks: { week: string; opened: number; closed: number }[] }) {
  const max = Math.max(1, ...weeks.flatMap((w) => [w.opened, w.closed]));
  return (
    <div className="flex h-40 items-end gap-3">
      {weeks.map((w) => (
        <div key={w.week} className="flex flex-1 flex-col items-center gap-1" title={`Week of ${w.week}: ${w.opened} opened, ${w.closed} closed`}>
          <div className="flex h-32 w-full items-end justify-center gap-1">
            <div className="w-1/3 rounded-t bg-warning" style={{ height: `${(w.opened / max) * 100}%` }} aria-label={`${w.opened} opened`} />
            <div className="w-1/3 rounded-t bg-success" style={{ height: `${(w.closed / max) * 100}%` }} aria-label={`${w.closed} closed`} />
          </div>
          <span className="text-[11px] text-ink-muted">{w.week.slice(5)}</span>
        </div>
      ))}
    </div>
  );
}
