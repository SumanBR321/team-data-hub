import Link from "next/link";

// Bar charts in plain HTML/CSS (D-32). Hovering or focusing a row shows the exact split, clicking it opens
// the fix queue filtered to it. The exploited part comes first, in tag red, with a gap before the rest.
export type Bar = { label: string; value: number; highlight?: number; href?: string };

const Key = ({ className, children }: { className: string; children: string }) => (
  <span className="inline-flex items-center gap-1.5"><span className={`size-2.5 rounded-[2px] ${className}`} aria-hidden="true" />{children}</span>
);

const Tip = ({ children }: { children: string }) => (
  <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white group-hover:block group-focus-visible:block">{children}</span>
);

export function HBars({ bars }: { bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  if (bars.length === 0) return <p className="text-ink-muted">Nothing is open.</p>;
  return (
    <>
      <p className="mb-4 flex gap-5 text-sm text-ink-muted"><Key className="bg-tag-red">Exploited now</Key><Key className="bg-mark">Other open findings</Key></p>
      <ul>
        {bars.map((b) => {
          const hot = b.highlight ?? 0;
          const row = (
            <>
              <span className="truncate text-sm">{b.label}</span>
              <span className="flex h-5 items-stretch gap-0.5 border-l border-field">
                {hot > 0 && <span className={`min-w-1 bg-tag-red ${hot === b.value ? "rounded-r" : ""}`} style={{ width: `${(hot / max) * 88}%` }} />}
                {b.value > hot && <span className="rounded-r bg-mark" style={{ width: `${((b.value - hot) / max) * 88}%` }} />}
                <span className="pl-1.5 text-sm leading-5 font-semibold tabular-nums">{b.value}</span>
              </span>
              <Tip>{`${b.label}: ${b.value} open, ${hot} exploited now`}</Tip>
            </>
          );
          const grid = "group relative grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 rounded py-2 hover:bg-sunk";
          return <li key={b.label}>{b.href ? <Link href={b.href} className={grid}>{row}</Link> : <div className={grid}>{row}</div>}</li>;
        })}
      </ul>
    </>
  );
}

export function WeekBars({ weeks }: { weeks: { week: string; opened: number; closed: number }[] }) {
  const max = Math.max(1, ...weeks.flatMap((w) => [w.opened, w.closed]));
  const column = (n: number, colour: string) => (
    <div className="flex w-6 flex-col items-center justify-end">
      {n > 0 && <span className="text-xs font-semibold tabular-nums">{n}</span>}
      <div className={`w-full rounded-t ${colour}`} style={{ height: `${(n / max) * 8}rem` }} />
    </div>
  );
  return (
    <>
      <p className="mb-4 flex gap-5 text-sm text-ink-muted"><Key className="bg-mark-opened">Opened</Key><Key className="bg-tag-green">Closed</Key></p>
      <ol className="flex">
        {weeks.map((w) => {
          const label = new Date(`${w.week}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
          return (
            <li key={w.week} tabIndex={0} className="group relative flex-1">
              <div className="flex h-40 items-stretch justify-center gap-0.5 border-b border-field">
                {column(w.opened, "bg-mark-opened")}
                {column(w.closed, "bg-tag-green")}
              </div>
              <span className="mt-1.5 block text-center text-xs text-ink-muted">{label}</span>
              <Tip>{`Week of ${label}: ${w.opened} opened, ${w.closed} closed`}</Tip>
            </li>
          );
        })}
      </ol>
    </>
  );
}
