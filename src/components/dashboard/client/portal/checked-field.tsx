"use client";

import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** What's wrong with an email address, or null. Browsers accept "name@hotmail", which can't get an email. */
export function emailProblem(value: string): string | null {
  const email = value.trim();
  if (!email) return "Enter their email address.";
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email) ? null : "Enter the full email address, such as name@company.com.";
}

type Shared = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What's wrong with it now. Only shown once they've left the box or tried to send it. */
  problem: string | null;
  /** They've tried to send it. */
  tried?: boolean;
};

const FieldProblem = ({ id, children }: { id: string; children: ReactNode }) => (
  <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[0.875rem] text-destructive">
    <AlertCircle className="mt-[calc((1lh-1rem)/2)] h-4 w-4 shrink-0" aria-hidden="true" />{children}
  </p>
);

function useProblem({ problem, tried }: Pick<Shared, "problem" | "tried">) {
  const [left, setLeft] = useState(false);
  const [typed, setTyped] = useState(false);
  const id = useId();
  const shown = (left || tried) && problem;
  const about: ReactNode = shown ? (
    <FieldProblem id={`${id}-problem`}>{shown}</FieldProblem>
  ) : null;
  return {
    id,
    about,
    field: {
      id,
      "aria-invalid": shown ? true : undefined,
      "aria-describedby": shown ? `${id}-problem` : undefined,
      // Not for a box they've only passed through.
      leave: (value: string) => setLeft(typed || Boolean(value.trim())),
      type: () => setTyped(true),
    },
  };
}

export function CheckedInput({ label, value, onChange, problem, tried, className, ...props }: Shared & Omit<ComponentProps<typeof Input>, keyof Shared>) {
  const { about, field: { leave, type, ...field }, id } = useProblem({ problem, tried });
  return (
    <div>
      <div className="ctrl-field space-y-2">
        <Label htmlFor={id}>{label}</Label>
        <Input {...props} {...field} className={className} value={value} onChange={(event) => { type(); onChange(event.target.value); }} onBlur={() => leave(value)} />
      </div>
      {about}
    </div>
  );
}

export function CheckedTextarea({ label, value, onChange, problem, tried, ...props }: Shared & Omit<ComponentProps<typeof Textarea>, keyof Shared>) {
  const { about, field: { leave, type, ...field }, id } = useProblem({ problem, tried });
  return (
    <div>
      <div className="ctrl-field space-y-2">
        <Label htmlFor={id}>{label}</Label>
        <Textarea {...props} {...field} value={value} onChange={(event) => { type(); onChange(event.target.value); }} onBlur={() => leave(value)} />
      </div>
      {about}
    </div>
  );
}

/** One choice from a few, all in sight. */
export function Choices<T extends string>({ label, choices, value, onChange, problem, disabled }: {
  label: string;
  choices: readonly { id: T; label: string }[];
  value: T | null;
  onChange: (id: T) => void;
  /** Shown straight away, so only pass it once they've tried to send. */
  problem?: string | null;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} aria-describedby={problem ? `${id}-problem` : undefined} tabIndex={-1} data-problem={problem ? "" : undefined} className="rounded-md focus:outline-none">
      <p id={id} className="mb-2 text-[0.9375rem] font-semibold">{label}</p>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            aria-pressed={value === choice.id}
            disabled={disabled}
            onClick={() => onChange(choice.id)}
            className={cn(
              "min-h-10 rounded-full border px-3.5 text-[0.9375rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              value === choice.id ? "border-primary bg-primary text-primary-foreground" : "border-[hsl(var(--brief-button-border))] hover:bg-muted",
            )}
          >
            {choice.label}
          </button>
        ))}
      </div>
      {problem ? <FieldProblem id={`${id}-problem`}>{problem}</FieldProblem> : null}
    </div>
  );
}

/** Puts them in the first box that needs changing. Call it after showing what's wrong. */
export const goToProblem = (form: HTMLFormElement | null) =>
  requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-problem]')?.focus());
