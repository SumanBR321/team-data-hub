import Link from "next/link";
import type { ReactNode } from "react";

// Our own small UI kit (D-40): plain Tailwind on the brand tokens in globals.css (docs/ui-spec.md §2). No component library.

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-md bg-surface ${className}`}>{children}</section>;
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-[1.75rem] leading-tight font-bold">{title}</h1>
      {children && <p className="mt-1.5 max-w-[70ch] text-ink-muted">{children}</p>}
    </div>
  );
}

export const SectionTitle = ({ children }: { children: ReactNode }) => <h2 className="mb-3 text-lg leading-snug font-bold">{children}</h2>;

// The brand's one device: a workshop repair tag. The colour always means the same thing (see globals.css).
const TAG = {
  red: "bg-tag-red text-white",
  yellow: "bg-tag-yellow text-ink",
  manila: "bg-tag-manila text-ink",
  green: "bg-tag-green text-white",
} as const;
export type TagTone = keyof typeof TAG;

export function Tag({ tone, children, className = "" }: { tone: TagTone; children: ReactNode; className?: string }) {
  return <span className={`tag ${TAG[tone]} ${className}`}>{children}</span>;
}
export function BigTag({ tone, children, className = "" }: { tone: TagTone; children: ReactNode; className?: string }) {
  return <section className={`big-tag ${TAG[tone]} ${tone === "red" || tone === "green" ? "on-dark" : ""} ${className}`}>{children}</section>;
}

export function tagTone(f: { status: string; in_kev: boolean; max_severity_rank: number }): TagTone {
  if (f.status === "closed") return "green";
  return f.in_kev ? "red" : f.max_severity_rank >= 3 ? "yellow" : "manila";
}

export function Logo({ className = "h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 26 18" className={`w-auto ${className}`} aria-hidden="true">
      <path fill="var(--manila)" fillRule="evenodd" d="M5 0h21v18H5l-5-5V5Zm2 6.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z" />
    </svg>
  );
}

export const SEVERITY = ["Unknown", "Low", "Moderate", "High", "Critical"];

// Four notches plus the word, so severity reads without colour.
export function Severity({ rank }: { rank: number }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="flex gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => <span key={n} className={`h-3 w-1.5 rounded-[1px] ${n <= rank ? "bg-ink" : "bg-line"}`} />)}
      </span>
      {SEVERITY[rank] ?? "Unknown"}
    </span>
  );
}

export const percent = (epss: number) => (epss > 0 && epss < 0.01 ? "<1%" : `${Math.round(epss * 100)}%`);

// EPSS: the estimated chance that someone tries to exploit the flaw in the next 30 days.
export function Chance({ epss }: { epss: number | null }) {
  if (epss === null) return <span className="text-ink-muted">Not scored</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <span className="block h-full bg-ink" style={{ width: `${Math.max(epss * 100, 2)}%` }} />
      </span>
      <span className="tabular-nums">{percent(epss)}</span>
    </span>
  );
}

// A word with a coloured dot, for states such as "Active" or "Failed".
const DOT = { green: "bg-tag-green", red: "bg-tag-red", yellow: "bg-tag-yellow", none: "bg-field" } as const;
export function Status({ tone, children }: { tone: keyof typeof DOT; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={`size-2 rounded-full ${DOT[tone]}`} aria-hidden="true" />
      {children}
    </span>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <div role="status" className="mb-5 rounded-md bg-tag-yellow/30 px-4 py-2.5">{children}</div>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-12">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-[60ch] text-ink-muted">{children}</div>}
    </div>
  );
}

export function Forbidden() {
  return (
    <Panel>
      <EmptyState title="You don't have access to this page">
        Managers and Admins can open it. <Link href="/" className={link}>Go to the fix queue</Link>
      </EmptyState>
    </Panel>
  );
}

export const link = "font-medium text-link underline decoration-line underline-offset-4 hover:decoration-link";

const buttonBase = "inline-flex min-h-9 items-center justify-center rounded px-3.5 text-sm font-semibold whitespace-nowrap disabled:cursor-wait disabled:opacity-60";
export const button = {
  primary: `${buttonBase} bg-enamel text-white hover:bg-enamel-deep`,
  secondary: `${buttonBase} border border-field bg-surface text-ink hover:bg-ground`,
  // For actions repeated on every row, so a long list stays calm.
  quiet: "min-h-9 rounded px-2 text-sm font-semibold whitespace-nowrap text-link underline-offset-4 hover:underline disabled:cursor-wait disabled:opacity-60",
  quietDanger: "min-h-9 rounded px-2 text-sm font-semibold whitespace-nowrap text-red-text underline-offset-4 hover:underline disabled:cursor-wait disabled:opacity-60",
  danger: `${buttonBase} bg-tag-red text-white hover:bg-red-text`,
};
export const input = "min-h-9 w-full rounded border border-field bg-surface px-2.5 text-sm text-ink placeholder:text-ink-muted hover:border-ink";

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

// One place decides how dates look. India time, because the daily scan is set in it.
export function dateTime(date: Date | string): string {
  return new Date(date).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}
export function day(date: Date | string): string {
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export function timeAgo(date: Date | string | null): string {
  if (!date) return "Never";
  const s = Math.round((Date.now() - new Date(date).getTime()) / 1000);
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (s < 60) return "Just now";
  if (s < 3600) return say(Math.round(s / 60), "minute");
  if (s < 86400) return say(Math.round(s / 3600), "hour");
  return say(Math.round(s / 86400), "day");
}
