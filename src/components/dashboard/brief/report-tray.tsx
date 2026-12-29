"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { PointList } from "@/assessments/plugins/report/points";
import { AssessmentMark, BriefCard, BriefCardTitle, BriefFlag } from "@/components/dashboard/brief/brief-ui";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { count, countErrors, errorsIn, isMarked, resultId, resultName, type ReportResult } from "@/lib/hiring-manager/report-facts";
import { pointsFrom } from "@/lib/hiring-manager/report-points";

/** One assessment's part of the side panel, behind its name. */
function Drop({ name, about, startOpen, onOpenAssessment, children }: { name: string; about: ReactNode; startOpen: boolean; onOpenAssessment: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <Collapsible asChild open={open} onOpenChange={setOpen}>
      <li className="border-t border-border first:border-t-0">
        <CollapsibleTrigger className="group flex min-h-14 w-full items-center gap-3 rounded-md py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 font-semibold leading-snug"><AssessmentMark name={name} /><span className="min-w-0 break-words">{name}</span></span>
            <span className="mt-0.5 block text-[0.875rem] text-muted-foreground">{about}</span>
          </span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180 group-hover:text-foreground" />
        </CollapsibleTrigger>
        <CollapsibleContent className="ctrl-drop overflow-hidden">
          <div className="pb-4 pt-1">
            {children}
            <button type="button" onClick={onOpenAssessment} className="mt-3 inline-flex min-h-10 items-center rounded-md text-[0.9375rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              See the full result<span className="sr-only"> for {name}</span>
            </button>
          </div>
        </CollapsibleContent>
      </li>
    </Collapsible>
  );
}

/** What went seriously wrong, above the decision so nobody decides without seeing it. */
export function ErrorsTray({ results, onOpen }: { results: readonly ReportResult[]; onOpen: (id: string) => void }) {
  const marked = results.filter(isMarked);
  if (!marked.length) return null;
  const found = marked.map((result) => ({ result, ...errorsIn(result) })).filter(({ errors }) => errors.length);
  return (
    <BriefCard boxed aria-labelledby="errors" className={found.length ? "!pb-1" : undefined}>
      <BriefCardTitle id="errors">Critical errors and risk flags</BriefCardTitle>
      {found.length ? (
        <ul className="mt-1.5">
          {found.map(({ result, errors, word }) => (
            <Drop key={resultId(result)} name={resultName(result)} startOpen onOpenAssessment={() => onOpen(resultId(result))} about={<BriefFlag tone={errors.every(({ minor }) => minor) ? "warn" : "bad"}>{countErrors({ errors, word })}</BriefFlag>}>
              <ul className="space-y-3.5">
                {errors.map(({ id, label, detail, question }) => (
                  <li key={id} className="break-words text-[0.9375rem]">
                    <p className="font-semibold leading-snug">{label}</p>
                    {detail ? <p className="mt-0.5 text-[0.875rem] text-muted-foreground">{detail}</p> : null}
                    {question ? <p className="mt-1 text-muted-foreground"><span className="font-semibold text-foreground">Ask: </span>{question}</p> : null}
                  </li>
                ))}
              </ul>
            </Drop>
          ))}
        </ul>
      ) : (
        <p className="mt-2 flex items-start gap-2 text-[0.9375rem] text-muted-foreground"><Check className="mt-1 h-4 w-4 shrink-0 text-success" aria-hidden="true" />{marked.length < results.length ? "None so far." : "None found."}</p>
      )}
    </BriefCard>
  );
}

/** Where they were weakest, under the decision, with what to ask. */
export function AreasTray({ results, onOpen }: { results: readonly ReportResult[]; onOpen: (id: string) => void }) {
  const groups = results.map((result) => {
    // Risk flags are already above the decision.
    const flagged = errorsIn(result).errors.length > 0;
    return { result, points: pointsFrom(result.metrics?.insights).filter(({ id, tone }) => tone !== "good" && !(flagged && id.startsWith("flag-"))) };
  }).filter(({ points }) => points.length);
  if (!groups.length) return null;
  return (
    <BriefCard boxed aria-labelledby="areas" className="!pb-1">
      <BriefCardTitle id="areas">Areas to develop</BriefCardTitle>
      <ul className="mt-1.5">
        {groups.map(({ result, points }) => {
          const bad = points.filter(({ tone }) => tone === "bad").length;
          return (
            <Drop key={resultId(result)} name={resultName(result)} startOpen={false} onOpenAssessment={() => onOpen(resultId(result))} about={bad ? <BriefFlag tone="bad">{count(bad, "area to check", "areas to check")}</BriefFlag> : count(points.length, "area", "areas")}>
              <PointList points={[...points].sort((a, b) => Number(b.tone === "bad") - Number(a.tone === "bad"))} />
            </Drop>
          );
        })}
      </ul>
    </BriefCard>
  );
}
