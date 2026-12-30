"use client";

import Link from "next/link";
import { createContext, forwardRef, useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** False on a page outside the portal, such as a preview. */
const PortalPage = createContext(false);
export const PortalPageProvider = PortalPage.Provider;
export const useInPortal = () => useContext(PortalPage);

/** The page's name, what it's about and the main things to do. */
export function PageHeader({
  title,
  status,
  lead,
  back,
  aside,
  children,
}: {
  title: ReactNode;
  /** A short label beside the name, such as Live. */
  status?: ReactNode;
  lead?: ReactNode;
  back?: { href: string; label: string; onClick?: (event: React.MouseEvent) => void };
  /** Sits level with the back link. */
  aside?: ReactNode;
  /** Buttons, beside the name. */
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 print:hidden">
      {back || aside ? (
        <div className="mb-1 flex min-h-10 items-center justify-between gap-3">
          {back ? (
            <Link
              href={back.href}
              onClick={back.onClick}
              className="-ml-1 inline-flex min-h-10 min-w-0 items-center gap-1 rounded-md pr-2 text-[0.9375rem] font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{back.label}</span>
            </Link>
          ) : <span />}
          {aside}
        </div>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-72">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-balance break-words text-[1.625rem] font-semibold leading-tight tracking-[-0.015em]">{title}</h1>
            {status}
          </div>
          {lead ? <div className="mt-1 max-w-[46rem] text-pretty text-muted-foreground">{lead}</div> : null}
        </div>
        {children}
      </div>
    </header>
  );
}

const action =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-center text-[0.9375rem] font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60";
export const headerMainClass = cn(action, "bg-primary text-primary-foreground hover:bg-primary/90");
export const headerQuietClass = cn(action, "border border-[hsl(var(--brief-button-border))] bg-card text-foreground hover:bg-muted");

/** A small icon at the top of a side panel, such as Close. */
export const quickIconButton = "flex h-10 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:pointer-events-none aria-disabled:opacity-40";

export function PageHeaderActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2.5">{children}</div>;
}

/** Keeps a line under the chosen tab. It glides to a new choice and jumps on a resize. */
export function useGlidingLine<List extends HTMLElement = HTMLDivElement>(value: string) {
  const list = useRef<List>(null);
  const line = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const chosen = list.current?.querySelector<HTMLElement>('[data-chosen="true"]');
      if (!chosen || !line.current) return;
      line.current.style.transform = `translateX(${chosen.offsetLeft}px)`;
      line.current.style.width = `${chosen.offsetWidth}px`;
    };
    place();
    chosenIntoView(list.current);
    const resize = new ResizeObserver(() => {
      if (!line.current) return;
      line.current.style.transitionDuration = "0s";
      place();
      requestAnimationFrame(() => line.current?.style.removeProperty("transition-duration"));
    });
    if (list.current) for (const child of [list.current, ...list.current.children]) resize.observe(child);
    return () => resize.disconnect();
  }, [value]);
  return { list, line };
}

/** On a phone the tabs scroll sideways, so bring the chosen one into sight. */
function chosenIntoView(list: HTMLElement | null) {
  const chosen = list?.querySelector<HTMLElement>('[data-chosen="true"]');
  if (!list || !chosen || list.scrollWidth <= list.clientWidth) return;
  list.scrollLeft = chosen.offsetLeft - (list.clientWidth - chosen.offsetWidth) / 2;
}

export const tabClass = (chosen: boolean) => cn(
  "flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-md px-3 text-[0.9375rem] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  chosen ? "text-foreground" : "text-muted-foreground hover:text-foreground",
);
export const tabListClass = "ctrl-tabs flex gap-0.5 overflow-x-auto border-b border-border print:hidden";

/** The line under the chosen tab, moved by useGlidingLine. */
export const TabLine = forwardRef<HTMLSpanElement>(function TabLine(_props, ref) {
  return <span ref={ref} aria-hidden="true" className="ctrl-glide pointer-events-none absolute bottom-0 left-0 h-0.5 bg-primary transition-[transform,width]" />;
});

/** Chooses what the page shows, with how many there are of each. */
export function PageTabs<Id extends string>({
  label,
  choices,
  value,
  onChange,
  className,
}: {
  label: string;
  choices: readonly { id: Id; label: string; count?: number }[];
  value: Id;
  onChange: (id: Id) => void;
  className?: string;
}) {
  const { list, line } = useGlidingLine(value);
  return (
    <div ref={list} role="group" aria-label={label} className={cn(tabListClass, "relative", className)}>
      {choices.map((choice) => {
        const chosen = choice.id === value;
        return (
          <button
            key={choice.id}
            type="button"
            aria-pressed={chosen}
            data-chosen={chosen}
            onClick={() => onChange(choice.id)}
            className={tabClass(chosen)}
          >
            {choice.label}
            {choice.count === undefined ? null : (
              <span className={cn("rounded-full px-1.5 text-[0.8125rem] leading-5 tabular-nums", chosen ? "bg-primary text-primary-foreground" : "bg-[hsl(var(--brief-track))] text-foreground")}>{choice.count}</span>
            )}
          </button>
        );
      })}
      <TabLine ref={line} />
    </div>
  );
}
