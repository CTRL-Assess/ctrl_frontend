import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, Check, ChevronRight, X } from "lucide-react";
import type { CandidateStage } from "@/lib/hiring-manager/candidate-rows";
import { getAssessmentKey } from "@/lib/hiring-manager/assessment-matching";
import { cn } from "@/lib/utils";

/**
 * One part of the page. Headings, space and thin lines set it apart. Only
 * what sits at the side, such as the decision, has a box.
 */
export function BriefCard({ boxed = false, className, ...props }: ComponentProps<"section"> & { boxed?: boolean }) {
  return (
    <section
      className={cn(boxed ? "rounded-xl border border-border bg-[hsl(var(--brief-side))] px-4 py-5 text-card-foreground sm:px-5" : "ctrl-part", className)}
      {...props}
    />
  );
}

export function BriefCardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("text-[1.0625rem] font-semibold leading-snug", className)} {...props} />;
}

/** Something that needs them now. */
export function BriefCallout({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border border-[hsl(var(--brief-callout-border))] bg-[hsl(var(--brief-callout))] px-4 py-3 text-foreground sm:px-5">
      <div className="min-w-0 flex-1 basis-80">
        <p className="font-semibold leading-snug">{title}</p>
        {children ? <div className="text-[0.9375rem]">{children}</div> : null}
      </div>
      {action ? <div className="flex flex-wrap gap-3">{action}</div> : null}
    </div>
  );
}

/** The link at the end of a row. Name who or what it opens for screen readers. */
export function BriefRowLink({ href, about, children, className }: { href: string; about?: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md text-[0.9375rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <span>
        {children}
        {about ? <span className="sr-only"> for {about}</span> : null}
      </span>
      <ChevronRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

const flagStyle = {
  ok: { icon: Check, className: "text-success" },
  warn: { icon: AlertTriangle, className: "text-warning" },
  bad: { icon: X, className: "text-destructive" },
} as const;

export function BriefFlag({ tone, children }: { tone: keyof typeof flagStyle; children: ReactNode }) {
  const { icon: Icon, className } = flagStyle[tone];
  return (
    <span className={cn("flex items-start gap-1.5 font-medium", className)}>
      <Icon className="mt-[calc((1lh-1rem)/2)] h-4 w-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

const ASSESSMENT_COLOURS = new Set(["typing", "situational-judgement", "prioritisation", "call-simulation"]);
/** Each assessment keeps its colour wherever it's named. None are green, amber or red, which mean results. */
export function assessmentColour(name: string) {
  const key = getAssessmentKey(name);
  return `hsl(var(--brief-as-${ASSESSMENT_COLOURS.has(key) ? key : "other"}))`;
}
/** An assessment's colour, beside its name. */
export function AssessmentMark({ name, className }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]", className)} style={{ background: assessmentColour(name) }} />;
}

const stageTone: Record<CandidateStage, string> = {
  decide: "bg-primary text-primary-foreground",
  interview: "bg-[hsl(var(--brief-as-situational-judgement)/0.14)] text-foreground",
  passed: "bg-[hsl(var(--brief-as-call-simulation)/0.14)] text-foreground",
  doing: "bg-[hsl(var(--brief-as-typing)/0.16)] text-foreground",
  rejected: "bg-muted text-foreground",
  not_started: "text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border))]",
};
/** Where someone is, in words, with that stage's colour. */
export function StagePill({ stage, children }: { stage: CandidateStage; children: ReactNode }) {
  return <span className={cn("inline-flex max-w-full items-center rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold leading-5", stageTone[stage])}>{children}</span>;
}

const pillTone = {
  live: "bg-success/15 text-success",
  now: "bg-primary text-primary-foreground",
  quiet: "bg-muted text-muted-foreground",
} as const;

/** One word on where something is, such as Live. */
export function BriefPill({ tone = "quiet", children }: { tone?: keyof typeof pillTone; children: ReactNode }) {
  return <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold leading-5", pillTone[tone])}>{children}</span>;
}
export const statusTone = (status: string) => (status === "Live" ? "live" : "quiet") as keyof typeof pillTone;

/** A bar out of 100. Say the pass mark in words beside it. */
export function BriefBar({ value, below = false, className, label }: { value: number; below?: boolean; className?: string; label?: string }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("relative block h-2 overflow-hidden rounded-full bg-[hsl(var(--brief-track))]", className)}
    >
      <span
        className={cn("ctrl-fill absolute inset-y-0 left-0 rounded-full", below ? "bg-destructive" : "bg-[hsl(var(--brief-fill))]")}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </span>
  );
}

export type BriefPart = {
  id: string;
  name: string;
  /** How much of the whole it is. */
  size: number;
  /** The share of it they earned, from 0 to 1. Leave it out to fill it. */
  filled?: number;
  value: ReactNode;
  /** Anything else to say about it, such as its pass mark. */
  note?: string;
};

/** One bar split into its parts, each in its assessment's colour with what it's worth under it. */
export function BriefParts({ parts, label }: { parts: readonly BriefPart[]; label: string }) {
  const total = parts.reduce((sum, { size }) => sum + size, 0) || 1;
  // Under a thin part there's no room for its name, so they're listed instead.
  const roomy = parts.every(({ size }) => size / total >= 0.2);
  return (
    <div role="group" aria-label={label} className="ctrl-parts">
      <div aria-hidden="true" className="flex h-3.5 gap-[3px] overflow-hidden rounded-full">
        {parts.map(({ id, name, size, filled = 1 }) => (
          <span key={id} className="relative min-w-1 overflow-hidden" style={{ flex: `${size} 1 0` }}>
            <span className="absolute inset-0 opacity-20" style={{ background: assessmentColour(name) }} />
            <span className="ctrl-fill absolute inset-y-0 left-0" style={{ background: assessmentColour(name), width: `${Math.max(0, Math.min(1, filled)) * 100}%` }} />
          </span>
        ))}
      </div>
      <ul className={cn("mt-3 grid grid-cols-2 gap-x-4 gap-y-3", roomy ? "ctrl-parts-under" : "ctrl-parts-listed")}>
        {parts.map(({ id, name, note, size, value }) => (
          <li key={id} className="min-w-0 pr-2" style={roomy ? { flex: `${size} 1 0` } : undefined}>
            <p className="font-semibold tabular-nums">{value}</p>
            <p className="flex items-baseline gap-1.5 text-[0.875rem] leading-snug text-muted-foreground"><AssessmentMark name={name} className="translate-y-px" /><span className="min-w-0 break-words">{name}</span></p>
            {note ? <p className="text-[0.875rem] text-muted-foreground">{note}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const briefTable = {
  table: "w-full border-separate border-spacing-0 text-left",
  /** Its text lines up with the headings, and the row's highlight reaches past them. */
  shell: "ctrl-list -mx-3",
  head: "whitespace-nowrap border-b border-border px-3 py-2.5 text-[0.875rem] font-medium text-muted-foreground",
  cell: "border-b border-border px-3 py-3.5 align-middle text-[0.9375rem]",
} as const;

export function BriefEmpty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <BriefCard>
      <p className="text-[1.0625rem] font-semibold">{title}</p>
      {children ? <p className="mt-1 text-muted-foreground">{children}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </BriefCard>
  );
}

export function BriefLoading({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <BriefCard aria-busy="true">
      <p role="status" className="text-muted-foreground">{label}</p>
      <div aria-hidden="true" className="mt-4 space-y-3">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="h-10 rounded-lg bg-muted motion-safe:animate-pulse" />
        ))}
      </div>
    </BriefCard>
  );
}
