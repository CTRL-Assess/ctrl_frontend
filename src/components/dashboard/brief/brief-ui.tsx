import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, Check, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** One card of evidence on the page. */
export function BriefCard({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-xl border border-border bg-card px-5 py-6 text-card-foreground sm:px-8 sm:py-7", className)}
      {...props}
    />
  );
}

export function BriefCardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("text-[1.3125rem] font-semibold leading-snug tracking-[-0.01em]", className)} {...props} />;
}

/** Something that needs them now. */
export function BriefCallout({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[hsl(var(--brief-callout-border))] bg-[hsl(var(--brief-callout))] px-5 py-6 text-foreground sm:px-8 sm:py-7">
      <div className="min-w-0 flex-1 basis-80">
        <p className="text-[1.3125rem] font-semibold leading-snug">{title}</p>
        {children ? <div className="mt-1">{children}</div> : null}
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
        "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md text-[1rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
    <span className={cn("flex items-center gap-2 font-medium", className)}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

/** A bar out of 100, with a line where the standard is. */
export function BriefBar({ value, standard, below = false, className, label }: { value: number; standard?: number | null; below?: boolean; className?: string; label?: string }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("relative block h-2 rounded-full bg-[hsl(var(--brief-track))]", className)}
    >
      <span
        className={cn("absolute inset-y-0 left-0 rounded-full", below ? "bg-destructive" : "bg-[hsl(var(--brief-fill))]")}
        style={{ width: `${width}%` }}
      />
      {typeof standard === "number" ? (
        <span className="absolute -top-1 h-4 w-0.5 bg-foreground" style={{ left: `calc(${standard}% - 1px)` }} />
      ) : null}
    </span>
  );
}

/** How much each assessment counts, as one bar with its parts named below. */
export function BriefParts({ parts, label, rest = 0 }: { parts: readonly { id: string; name: string; size: number; value: string }[]; label: string; rest?: number }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-y-4 sm:flex-nowrap sm:gap-x-[3px]">
      {parts.map((part) => (
        <div key={part.id} className="min-w-[7.5rem] sm:min-w-[4.5rem]" style={{ flex: `${part.size} 1 0` }}>
          <span aria-hidden="true" className="block h-3 rounded-[3px] bg-[hsl(var(--brief-fill))]" />
          <p className="mt-3 text-[1.0625rem] font-semibold tabular-nums">{part.value}</p>
          <p className="pr-2 text-[0.9375rem] text-muted-foreground">{part.name}</p>
        </div>
      ))}
      {rest > 0 ? <span aria-hidden="true" className="hidden h-3 rounded-[3px] bg-[hsl(var(--brief-track))] sm:block" style={{ flex: `${rest} 1 0` }} /> : null}
    </div>
  );
}

export const briefTable = {
  table: "w-full border-separate border-spacing-0 text-left",
  head: "border-b border-border pb-3 pr-4 text-[0.9375rem] font-medium text-muted-foreground last:pr-0",
  cell: "border-b border-border py-3.5 pr-4 align-middle last:pr-0",
} as const;

export function BriefEmpty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <BriefCard>
      <p className="text-[1.3125rem] font-semibold">{title}</p>
      {children ? <p className="mt-1 text-muted-foreground">{children}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </BriefCard>
  );
}

export function BriefLoading({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <BriefCard aria-busy="true">
      <p role="status" className="text-muted-foreground">{label}</p>
      <div aria-hidden="true" className="mt-5 space-y-5">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="h-12 rounded-lg bg-muted motion-safe:animate-pulse" />
        ))}
      </div>
    </BriefCard>
  );
}
