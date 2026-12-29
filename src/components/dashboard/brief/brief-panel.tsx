"use client";

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Where a page's parts of the navy panel go. Undefined outside the portal. */
const BriefPanelSlot = createContext<{
  panel: HTMLElement | null;
  /** On a phone, the navy block under the page. Null where the panel sits beside it. */
  below: HTMLElement | null;
  beside: boolean;
} | undefined>(undefined);
export const BriefPanelSlotProvider = BriefPanelSlot.Provider;

export const useInBriefShell = () => useContext(BriefPanelSlot) !== undefined;

/**
 * The page's name, what it's about and the main thing to do. Shown in the navy
 * panel beside the page. On a page outside the portal, such as a preview, it's
 * a navy block at the top instead.
 */
export function BriefPanel({
  title,
  lead,
  back,
  aside,
  children,
  decision,
}: {
  title?: ReactNode;
  lead?: ReactNode;
  back?: { href: string; label: string; onClick?: (event: React.MouseEvent) => void };
  /** Sits level with the back link. */
  aside?: ReactNode;
  children?: ReactNode;
  /** What to decide. Under the page on a phone, so the evidence comes first. */
  decision?: ReactNode;
}) {
  const slot = useContext(BriefPanelSlot);
  const content = (
    <div className="space-y-6">
      <div>
        {back || aside ? (
          <div className="mb-1 flex min-h-11 items-center justify-between gap-3">
            {back ? (
              <Link
                href={back.href}
                onClick={back.onClick}
                className="inline-flex min-h-11 items-center gap-2 rounded-md font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {back.label}
              </Link>
            ) : <span />}
            {aside}
          </div>
        ) : null}
        {title ? (
          <h1 className="text-balance break-words text-[2.25rem] font-semibold leading-[1.15] tracking-[-0.02em]">
            {title}
          </h1>
        ) : null}
        {lead ? (
          <div className="mt-3 text-pretty text-[1.125rem] leading-[1.55] text-muted-foreground">{lead}</div>
        ) : null}
      </div>
      {children}
      {slot?.beside === false ? null : decision}
    </div>
  );
  if (slot === undefined) {
    return <div className="brief-panel mb-5 rounded-xl p-6 sm:p-8">{content}</div>;
  }
  return (
    <>
      {slot.panel ? createPortal(content, slot.panel) : null}
      {decision && !slot.beside && slot.below ? createPortal(decision, slot.below) : null}
    </>
  );
}

const action =
  "flex min-h-[3.125rem] w-full items-center justify-center gap-2 rounded-[0.625rem] px-4 text-center text-[1.0625rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60";
export const briefPanelMainClass = cn(action, "bg-primary text-primary-foreground hover:bg-primary/90");
export const briefPanelQuietClass = cn(action, "border border-[hsl(var(--brief-button-border))] text-foreground hover:bg-card");

/** The panel's buttons, one under another. */
export function BriefPanelActions({ children }: { children: ReactNode }) {
  return <div className="grid gap-3">{children}</div>;
}

/** Chooses what the page shows, with how many there are of each. */
export function BriefPanelChoices<Id extends string>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: readonly { id: Id; label: string; count?: number }[];
  value: Id;
  onChange: (id: Id) => void;
}) {
  return (
    <div role="group" aria-label={label} className="-mx-3 grid gap-1 max-[859px]:grid-cols-2">
      {choices.map((choice) => (
        <button
          key={choice.id}
          type="button"
          aria-pressed={choice.id === value}
          onClick={() => onChange(choice.id)}
          className={cn(
            "flex min-h-12 items-center justify-between gap-3 rounded-[0.625rem] px-3 text-left font-medium transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            choice.id === value ? "bg-card font-semibold text-foreground" : "text-muted-foreground",
          )}
        >
          <span>{choice.label}</span>
          <span className="tabular-nums">{choice.count}</span>
        </button>
      ))}
    </div>
  );
}
