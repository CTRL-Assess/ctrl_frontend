import { HIRING_STEP_LABELS, type HiringStep } from "@/lib/hiring-steps";
import { cn } from "@/lib/utils";

const stepTone: Record<HiringStep, string> = {
  passed_on: "bg-primary text-primary-foreground",
  checks_in_progress: "bg-[hsl(var(--brief-as-typing)/0.16)] text-foreground",
  hired: "bg-success/15 text-success",
  not_proceeding: "bg-muted text-foreground",
};

/** Where a final candidate is, in words, with that step's colour. */
export function StepPill({ step }: { step: HiringStep }) {
  return <span className={cn("inline-flex max-w-full items-center rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold leading-5", stepTone[step])}>{HIRING_STEP_LABELS[step]}</span>;
}
