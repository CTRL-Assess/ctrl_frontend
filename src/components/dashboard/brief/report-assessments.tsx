"use client";

import { ChevronRight } from "lucide-react";
import { PointList } from "@/assessments/plugins/report/points";
import { AssessmentMark, BriefBar, BriefCard, BriefCardTitle, BriefParts } from "@/components/dashboard/brief/brief-ui";
import { againstPassMark, amount, finite, headline, isMarked, resultId, resultName, whatItAdds } from "@/lib/hiring-manager/report-facts";
import type { ReportPoint } from "@/lib/hiring-manager/report-points";
import { cn } from "@/lib/utils";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

/** What each assessment earned towards the overall score. Null until they can all be added up. */
export function overallParts({ results, compositeScore }: HiringManagerCandidateReport) {
  if (results.length < 2 || compositeScore === null) return null;
  const parts = results.map((result) => {
    const worth = whatItAdds(result);
    return worth && { id: resultId(result), name: resultName(result), size: worth.weight, filled: worth.weight ? worth.adds / worth.weight : 0, value: <>{amount(worth.adds)} <span className="font-normal text-muted-foreground">of {amount(worth.weight)}</span></> };
  });
  return parts.every((part): part is NonNullable<typeof part> => part !== null) ? parts : null;
}

/** Only what's been approved for reports may be shown here. */
export const reportHighlights = ({ results }: HiringManagerCandidateReport): (ReportPoint & { from: string })[] => results.flatMap((result) => {
  const items = result.metrics?.publicHighlights;
  return Array.isArray(items)
    ? items.filter((item) => item?.kind === "strength" && typeof item.title === "string" && typeof item.evidence === "string")
      .map((item, index) => ({ id: `${resultId(result)}-${index}`, tone: "good" as const, label: "Strength", title: item.title as string, evidence: item.evidence as string, from: resultName(result) }))
    : [];
});

export function ReportAssessments({ report, onOpen }: { report: HiringManagerCandidateReport; onOpen: (id: string) => void }) {
  const { results, compositeScore } = report;
  const parts = overallParts(report);
  const highlights = reportHighlights(report);

  if (!results.length) {
    return <BriefCard><p className="text-muted-foreground">No assessments are assigned to this candidate.</p></BriefCard>;
  }
  return (
    <>
      {parts && compositeScore !== null ? (
        <BriefCard aria-labelledby="made-up">
          <BriefCardTitle id="made-up" className="mb-4">How the {amount(compositeScore)} is made up</BriefCardTitle>
          <BriefParts label="What each assessment adds, out of what it's worth" parts={parts} />
        </BriefCard>
      ) : null}

      <BriefCard aria-labelledby="assessments">
        <BriefCardTitle id="assessments" className="mb-1.5">Assessments</BriefCardTitle>
        <ul className="ctrl-results -mx-3 divide-y divide-border">
          {results.map((result) => {
            const id = resultId(result);
            const name = resultName(result);
            const score = isMarked(result) ? finite(result.numericScore)! : null;
            const below = score !== null && result.passed === false;
            return (
              <li key={id}>
                <h3>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => onOpen(id)}
                    className="ctrl-result group grid w-full grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-4 gap-y-3 rounded-lg px-3 py-5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-x-6 [@media(hover:hover)]:hover:bg-muted/60"
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-semibold leading-snug"><AssessmentMark name={name} /><span className="min-w-0 break-words">{name}</span></span>
                      <span className="mt-0.5 block text-[0.9375rem] font-normal text-muted-foreground">{headline(result)}</span>
                    </span>
                    {score === null ? <span className="ctrl-result-bar ctrl-result-none" /> : (
                      <span className="ctrl-result-bar">
                        <BriefBar value={score} below={below} label={`${amount(score)} out of 100`} />
                        <span className={cn("mt-1.5 block text-[0.875rem] font-normal", below ? "font-medium text-destructive" : "text-muted-foreground")}>{againstPassMark(result)}</span>
                      </span>
                    )}
                    <span className={cn("text-right text-[1.5rem] font-semibold leading-none tracking-[-0.015em] tabular-nums", below && "text-destructive", score === null && "text-muted-foreground")}>
                      {score === null ? "–" : Math.round(score)}
                    </span>
                    <ChevronRight aria-hidden="true" className="h-5 w-5 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </button>
                </h3>
              </li>
            );
          })}
        </ul>
      </BriefCard>

      {highlights.length ? (
        <BriefCard aria-labelledby="highlights">
          <BriefCardTitle id="highlights" className="mb-4">What they did well</BriefCardTitle>
          <PointList points={highlights} className="sm:grid-cols-2" />
        </BriefCard>
      ) : null}
    </>
  );
}
