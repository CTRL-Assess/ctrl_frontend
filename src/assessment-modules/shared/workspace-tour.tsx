"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, MousePointerClick } from "lucide-react";
import { Button } from "@/components/ui/button";

export type TourStep = {
  /** Matches a `data-tour` attribute inside the workspace; omit for a general step. */
  target?: string;
  title: string;
  text: string;
};

/**
 * Explore stage: the real workspace, which the candidate can try freely
 * (nothing is saved, timed or marked), with a step-by-step tour that
 * highlights each part in turn.
 */
export function WorkspaceTour({
  title,
  description,
  steps,
  children,
}: {
  title: string;
  description: string;
  steps: readonly TourStep[];
  children: ReactNode;
}) {
  const [current, setCurrent] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const step = steps[current];

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.querySelectorAll("[data-tour-focus]").forEach((element) => element.removeAttribute("data-tour-focus"));
    if (!step?.target) return;
    const target = stage.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    if (!target) return;
    target.setAttribute("data-tour-focus", "");
    const rect = target.getBoundingClientRect();
    if (rect.top < 96 || rect.bottom > window.innerHeight) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
  }, [step]);

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-2 border-b border-border px-5 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
        <p className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          <MousePointerClick className="h-3.5 w-3.5" aria-hidden="true" />
          Try it: nothing here is saved or marked
        </p>
      </div>

      <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <ol className="space-y-1.5" aria-label="Tour steps">
            {steps.map((item, index) => {
              const active = index === current;
              const seen = index < current;
              return (
                <li key={item.title}>
                  <button
                    type="button"
                    aria-current={active ? "step" : undefined}
                    onClick={() => setCurrent(index)}
                    className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      active ? "border-primary bg-primary/10" : "border-transparent hover:bg-muted/60"
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${
                        active ? "bg-primary text-primary-foreground" : seen ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                      }`}
                      aria-hidden="true"
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm ${active ? "font-semibold text-foreground" : "font-medium text-muted-foreground"}`}>{item.title}</span>
                      {active ? <span className="mt-1 block text-sm leading-6 text-foreground/80">{item.text}</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="sr-only" aria-live="polite">
            Step {current + 1} of {steps.length}: {step?.title}. {step?.text}
          </p>
          <div className="mt-4 flex items-center justify-between gap-2">
            <Button type="button" variant="outline" size="sm" className="min-h-10" disabled={current === 0} onClick={() => setCurrent((value) => value - 1)}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Previous
            </Button>
            <span className="text-xs tabular-nums text-muted-foreground">{current + 1} / {steps.length}</span>
            <Button type="button" size="sm" className="min-h-10" disabled={current === steps.length - 1} onClick={() => setCurrent((value) => value + 1)}>
              Next tip <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </aside>

        <div
          ref={stageRef}
          className="min-w-0 [&_[data-tour-focus]]:relative [&_[data-tour-focus]]:z-20 [&_[data-tour-focus]]:rounded-md [&_[data-tour-focus]]:outline [&_[data-tour-focus]]:outline-[3px] [&_[data-tour-focus]]:outline-offset-4 [&_[data-tour-focus]]:outline-primary [&_[data-tour-focus]]:transition-[outline-color] motion-reduce:[&_[data-tour-focus]]:transition-none"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
