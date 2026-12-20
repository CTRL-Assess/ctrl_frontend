"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  steps: readonly string[];
  current: number;
  /** Label of the forward button; omit on the last step, where the page has its own start button. */
  nextLabel?: string;
  onBack: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
};

/**
 * Preparation progress and navigation in one sticky tray: a numbered step
 * line (done, current, upcoming) with Back and Continue beside it. Earlier
 * steps can be revisited by clicking them; later ones are reached by Continue.
 */
export function PreparationTray({ steps, current, nextLabel, onBack, onNext, onJump }: Props) {
  return (
    <nav
      aria-label="Your place in preparation"
      className="sticky top-0 z-30 border-b border-border bg-background/95 px-5 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-8"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-xs font-medium tabular-nums text-muted-foreground sm:hidden">
            Step {current + 1} of {steps.length} · <span className="font-semibold text-foreground">{steps[current]}</span>
          </p>
          <ol className="flex items-center">
            {steps.map((title, index) => {
              const done = index < current;
              const isCurrent = index === current;
              const marker = (
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold tabular-nums transition-colors motion-reduce:transition-none ${
                    isCurrent
                      ? "border-primary bg-primary text-primary-foreground"
                      : done
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                  aria-hidden="true"
                >
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
                </span>
              );
              const label = (
                <span
                  className={`whitespace-nowrap text-xs ${
                    isCurrent
                      ? "hidden font-semibold text-foreground sm:inline"
                      : `hidden 2xl:inline ${done ? "text-foreground" : "text-muted-foreground"}`
                  }`}
                >
                  {title}
                </span>
              );
              return (
                <li
                  key={title}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`flex min-w-0 items-center ${index < steps.length - 1 ? "flex-1" : ""}`}
                >
                  {done ? (
                    <button
                      type="button"
                      onClick={() => onJump(index)}
                      className="flex min-h-11 items-center gap-2 rounded-md px-1 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      aria-label={`Step ${index + 1}, ${title}, completed. Go back to this step`}
                    >
                      {marker}
                      {label}
                    </button>
                  ) : (
                    <span
                      className="flex min-h-11 items-center gap-2 px-1"
                      aria-label={`Step ${index + 1}, ${title}${isCurrent ? ", current" : ""}`}
                    >
                      {marker}
                      {label}
                    </span>
                  )}
                  {index < steps.length - 1 ? (
                    <span
                      className={`mx-1.5 h-0.5 min-w-6 flex-1 rounded-full ${index < current ? "bg-primary" : "bg-border"}`}
                      aria-hidden="true"
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex items-center justify-between gap-3 lg:min-w-[28rem] lg:justify-end">
          <p className="hidden text-xs font-medium tabular-nums text-muted-foreground sm:block lg:hidden">
            Step {current + 1} of {steps.length}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 lg:w-24 lg:shrink-0"
              onClick={onBack}
              disabled={current === 0}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </Button>
            {nextLabel ? (
              <Button type="button" className="min-h-11 whitespace-nowrap lg:w-[16rem] lg:shrink-0" onClick={onNext}>
                {nextLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : (
              <span className="hidden h-11 lg:block lg:w-[16rem] lg:shrink-0" aria-hidden="true" />
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
