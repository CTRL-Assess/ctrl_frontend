import { BriefFlag } from "@/components/dashboard/brief/brief-ui";
import { describeFlags, type CandidateScore } from "@/lib/hiring-manager/candidate-rows";
import { cn } from "@/lib/utils";

const PENDING = { abandoned: "Abandoned", submitted: "Being marked", pending: "Not finished", completed: "No score" } as const;

export const scoreText = ({ score, status }: CandidateScore) => (score === null ? PENDING[status] : String(Math.round(score)));

export function CandidateFlag({ scores }: { scores: CandidateScore[] }) {
  const flag = describeFlags(scores);
  if (!flag) return null;
  return flag.tone === "ok"
    ? <span className="text-muted-foreground">{flag.text}</span>
    : <BriefFlag tone={flag.tone}>{flag.text}</BriefFlag>;
}

/** Their overall score. A dash until everything is marked. */
export function OverallScore({ value, className }: { value: number | null; className?: string }) {
  return (
    <span className={cn("text-[1.375rem] font-semibold leading-none tracking-[-0.015em] tabular-nums", className)}>
      <span className="sr-only">Overall score </span>
      {value ?? <span className="text-muted-foreground"><span aria-hidden="true">–</span><span className="sr-only">not ready</span></span>}
    </span>
  );
}
