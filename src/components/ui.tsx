import Link from "next/link";
import type { ReactNode } from "react";

// Our own small UI kit (D-40): plain Tailwind on the docs/ui-spec.md §2 tokens. No component library.

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-surface p-5 shadow-sm ${className}`}>{children}</section>;
}

export function PageTitle({ title, context }: { title: string; context?: string }) {
  return (
    <div className="mb-5">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {context && <p className="mt-1 text-sm text-ink-muted">{context}</p>}
    </div>
  );
}

const BADGE = {
  danger: "bg-[#fde6ee] text-[#b0003a]",
  warning: "bg-[#fff1d6] text-[#7a5200]",
  info: "bg-[#e3f4fa] text-[#0a6f90]",
  success: "bg-[#e3f6ec] text-[#00703a]",
  neutral: "bg-[#efefef] text-[#5b5b5b]",
  primary: "bg-surface-tint text-primary",
} as const;

// Colour always comes with text (never colour alone) — ui-spec §2.
export function Badge({ tone, children }: { tone: keyof typeof BADGE; children: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[tone]}`}>{children}</span>;
}

export const SEVERITY = ["Unknown", "Low", "Moderate", "High", "Critical"];
export function SeverityBadge({ rank }: { rank: number }) {
  const tone = rank >= 4 ? "danger" : rank === 3 ? "warning" : "neutral";
  return <Badge tone={tone}>{SEVERITY[rank] ?? "Unknown"}</Badge>;
}

export function StatCard({ label, value, href, tone }: { label: string; value: ReactNode; href?: string; tone?: "danger" | "warning" | "success" }) {
  const colour = tone === "danger" ? "text-danger" : tone === "warning" ? "text-[#b07a10]" : tone === "success" ? "text-success" : "";
  const body = (
    <div className="rounded-xl border border-line bg-surface px-4 py-3 shadow-sm transition-colors hover:bg-surface-tint">
      <div className="text-xs text-ink-muted">{label}</div>
      <div className={`text-2xl font-semibold tabular-nums ${colour}`}>{value}</div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Chip({ href, active, children }: { href: string; active?: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1 text-xs ${active ? "border-primary bg-surface-tint text-primary" : "border-line bg-surface text-ink-muted hover:bg-surface-tint"}`}
    >
      {children}
    </Link>
  );
}

export function Notice({ tone, children }: { tone: "warning" | "danger" | "info"; children: ReactNode }) {
  const style = tone === "danger" ? "border-danger bg-[#fde6ee] text-[#8a002d]" : tone === "warning" ? "border-warning bg-[#fff8e6] text-[#7a5200]" : "border-info bg-[#e3f4fa] text-[#0a5f7a]";
  return <div role="status" className={`mb-4 rounded-lg border px-4 py-2 text-sm ${style}`}>{children}</div>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-ink-muted">{children}</div>}
    </div>
  );
}

export function Forbidden() {
  return (
    <Card className="text-center">
      <p className="font-medium">You don&apos;t have access to this page</p>
      <p className="mt-1 text-sm text-ink-muted">Ask your Admin if you think you should.</p>
    </Card>
  );
}

export const button = {
  primary: "rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-60",
  secondary: "rounded-lg border border-line bg-surface px-3 py-1.5 text-sm hover:bg-surface-tint disabled:opacity-60",
  danger: "rounded-lg border border-danger px-3 py-1.5 text-sm text-danger hover:bg-[#fde6ee] disabled:opacity-60",
};
export const input = "rounded-lg border border-line bg-surface px-3 py-1.5 text-sm focus:outline-2 focus:outline-primary";

export function timeAgo(date: Date | string | null): string {
  if (!date) return "never";
  const s = Math.round((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
