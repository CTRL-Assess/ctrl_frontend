import { BriefBar, BriefFlag } from "@/components/dashboard/brief/brief-ui";
import { describeFlags, type CandidateScore } from "@/lib/hiring-manager/candidate-rows";
import { cn } from "@/lib/utils";

const PENDING = { abandoned: "Abandoned", submitted: "Being marked", pending: "Not finished", completed: "No score" } as const;

export const scoreText = ({ score, status }: CandidateScore) => (score === null ? PENDING[status] : String(Math.round(score)));

export function CandidateFlag({ scores }: { scores: CandidateScore[] }) {
  const flag = describeFlags(scores);
  return flag ? <BriefFlag tone={flag.tone}>{flag.text}</BriefFlag> : null;
}

/** Their overall score, large. A dash until everything is marked. */
export function OverallScore({ value, className }: { value: number | null; className?: string }) {
  return (
    <span className={cn("text-[2rem] font-semibold leading-none tracking-[-0.02em] tabular-nums", className)}>
      <span className="sr-only">Overall score </span>
      {value ?? <span className="text-muted-foreground"><span aria-hidden="true">–</span><span className="sr-only">not ready</span></span>}
    </span>
  );
}

/** Each score as a bar, with a line where this campaign's standard is. */
export function CandidateScoreBars({ scores }: { scores: CandidateScore[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-[1.125rem] gap-y-4 lg:grid-cols-4">
      {scores.map((item) => {
        const below = item.metStandard === false;
        return (
          <div key={item.name} className="flex min-w-0 flex-col">
            <dt className="text-[0.9375rem] text-muted-foreground">{item.name}</dt>
            <dd className="mt-auto">
              <span className={cn(
                "block tabular-nums",
                item.score === null ? "text-[1rem] text-muted-foreground" : "text-[1.1875rem] font-semibold",
                below && "text-destructive",
              )}>
                {scoreText(item)}
                {below ? <span className="sr-only">, below the standard</span> : null}
              </span>
              <BriefBar className="my-2" value={item.score ?? 0} standard={item.standard} below={below} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
