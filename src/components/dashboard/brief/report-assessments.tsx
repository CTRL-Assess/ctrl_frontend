"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { asFlags } from "@/assessments/plugins/report/breakdown-common";
import { getAssessmentUiPlugin } from "@/assessments/plugins/registry";
import { BriefBar, BriefCallout, BriefCard, BriefCardTitle, BriefParts } from "@/components/dashboard/brief/brief-ui";
import { AssessmentEvidence, figure, reportRisks, RisksPanel, type ReportResult } from "@/components/dashboard/candidate-report-drill-down";
import { getAssessmentKey } from "@/lib/hiring-manager/assessment-matching";
import { criticalErrorCount, riskFlagCount } from "@/lib/hiring-manager/candidate-rows";
import { reportStatus } from "@/lib/hiring-manager/report-presentation";
import { cn } from "@/lib/utils";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

const amount = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const finite = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const count = (value: number, one: string, many: string) => (value === 0 ? `No ${many}` : `${value} ${value === 1 ? one : many}`);
const idOf = (result: ReportResult) => result.campaignAssessmentId ?? result.id;
const nameOf = (result: ReportResult) => result.title ?? getAssessmentUiPlugin(result.assessment)?.title ?? result.assessment;
const isMarked = (result: ReportResult) => result.assessmentStatus === "completed" && finite(result.numericScore) !== null;

/** The one or two facts that say most about how they did. */
function headline(result: ReportResult): string {
  if (!isMarked(result)) return reportStatus(result);
  const { metrics } = result;
  switch (getAssessmentKey(result.assessment)) {
    case "typing": {
      const speed = finite(result.wpm) ?? finite(metrics?.wpm);
      const accuracy = finite(result.accuracy) ?? finite(metrics?.accuracy);
      const said = [speed === null ? null : `${Math.round(speed)} words a minute`, accuracy === null ? null : `${Math.round(accuracy)}% accurate`].filter(Boolean);
      return said.join(", ") || reportStatus(result);
    }
    case "situational-judgement":
      return count(riskFlagCount(result), "risk flag", "risk flags");
    case "prioritisation": {
      const high = finite(metrics?.highPriorityAccuracy);
      return high === null ? reportStatus(result) : `${Math.round(high)}% of high-priority incidents right`;
    }
    case "call-simulation":
      return count(finite(metrics?.criticalErrorsCount) ?? criticalErrorCount(result), "critical error", "critical errors");
    default:
      return reportStatus(result);
  }
}

/** How the score sits against the standard, and what it's worth. */
function meaning(result: ReportResult): string | null {
  const score = finite(result.numericScore);
  if (!isMarked(result) || score === null) return null;
  const standard = finite(result.metrics?.configuredThreshold);
  const weight = finite(result.weight);
  const said: string[] = [];
  if (standard !== null && result.passed !== null && result.passed !== undefined) {
    const by = Math.abs(score - standard);
    said.push(`${result.passed ? "Met" : "Missed"} the standard of ${amount.format(standard)}${by >= 0.1 && score >= standard === result.passed ? ` by ${amount.format(by)}` : ""}.`);
  }
  if (weight !== null) said.push(`Counts for ${amount.format(weight)}%, so it adds ${amount.format((score * weight) / 100)} to the overall score.`);
  return said.join(" ") || null;
}

/** The serious flags, first, so nobody decides without seeing them. */
function SeriousFlags({ results }: { results: ReportResult[] }) {
  return results.map((result) => {
    const flags = asFlags(result.metrics?.criticalFlags).filter(({ severity }) => severity === undefined || severity === "material");
    if (!flags.length) return null;
    const risk = getAssessmentKey(result.assessment) === "situational-judgement";
    return (
      <BriefCallout key={idOf(result)} title={`${count(flags.length, risk ? "risk flag" : "critical error", risk ? "risk flags" : "critical errors")} in ${nameOf(result).toLowerCase()}`}>
        <ul className="mt-3 space-y-2">
          {flags.map((flag, index) => (
            <li key={`${flag.scenarioId}-${flag.id}-${index}`} className="rounded-[0.625rem] bg-card px-4 py-3">
              <p className="break-words font-semibold">{flag.label}</p>
              {flag.category ? <p className="text-[0.9375rem] text-muted-foreground">{flag.category}</p> : null}
            </li>
          ))}
        </ul>
      </BriefCallout>
    );
  });
}

export function ReportAssessments({ report, onRefresh }: { report: HiringManagerCandidateReport; onRefresh: () => void }) {
  const { results, compositeScore } = report;
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setOpen((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const complete = results.length > 0 && results.every(isMarked);
  const weighted = results.every(({ weight }) => finite(weight) !== null);
  const highlights = results.flatMap((result) => {
    const items = result.metrics?.publicHighlights;
    // Only what's been approved for reports may be shown here.
    return Array.isArray(items)
      ? items.filter((item) => item?.kind === "strength" && typeof item.title === "string" && typeof item.evidence === "string")
        .map((item) => ({ title: item.title as string, evidence: item.evidence as string, from: nameOf(result) }))
      : [];
  });

  if (!results.length) {
    return <BriefCard><p className="text-muted-foreground">No assessments are assigned to this candidate.</p></BriefCard>;
  }
  return (
    <>
      <SeriousFlags results={results} />

      <BriefCard aria-label="Assessments" className="py-1 sm:py-2">
        <ul className="divide-y divide-border">
          {results.map((result) => {
            const id = idOf(result);
            const isOpen = open.has(id);
            const marked = isMarked(result);
            const score = marked ? finite(result.numericScore)! : null;
            const standard = finite(result.metrics?.configuredThreshold);
            const below = marked && result.passed === false;
            const plugin = getAssessmentUiPlugin(result.assessment);
            return (
              <li key={id} id={`assessment-${id}`} className="scroll-mt-4">
                <h2>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`breakdown-${id}`}
                    onClick={() => toggle(id)}
                    className="grid w-full grid-cols-[minmax(0,1fr)_auto_1.5rem] items-center gap-x-5 gap-y-3 rounded-md py-6 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[minmax(0,1fr)_minmax(8rem,18rem)_3rem_1.5rem] sm:gap-x-8"
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-[1.1875rem] font-semibold leading-snug">{nameOf(result)}</span>
                      <span className={cn("block font-normal text-muted-foreground", below && "text-destructive")}>
                        {below ? `Below the standard. ${headline(result)}` : headline(result)}
                      </span>
                    </span>
                    {score === null ? <span className="hidden sm:block" /> : (
                      <BriefBar
                        className="col-span-3 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1"
                        value={score}
                        standard={standard}
                        below={below}
                        label={`${amount.format(score)} out of 100${standard === null ? "" : `, the standard is ${amount.format(standard)}`}`}
                      />
                    )}
                    <span className={cn("text-right text-[1.75rem] font-semibold leading-none tracking-[-0.02em] tabular-nums", below && "text-destructive", score === null && "text-muted-foreground")}>
                      {score === null ? "–" : Math.round(score)}
                    </span>
                    <ChevronDown aria-hidden="true" className={cn("h-5 w-5 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} />
                  </button>
                </h2>
                {isOpen ? (
                  <div id={`breakdown-${id}`} className="space-y-6 pb-7 [&_[data-score-summary]]:hidden">
                    {meaning(result) ? <p>{meaning(result)}</p> : null}
                    {marked && plugin?.headlineMetrics.length ? (
                      <dl className="grid gap-4 sm:grid-cols-3">
                        {plugin.headlineMetrics.slice(0, 3).map((metric) => {
                          const value = result.metrics?.[metric.key];
                          const maximum = metric.maximumKey ? result.metrics?.[metric.maximumKey] : null;
                          return (
                            <div key={metric.key}>
                              <dt className="text-[0.9375rem] text-muted-foreground">{metric.label}</dt>
                              <dd className="text-[1.1875rem] font-semibold tabular-nums">{figure(value)}{value == null ? "" : maximum == null ? metric.suffix ?? "" : ` of ${figure(maximum)}`}</dd>
                            </div>
                          );
                        })}
                      </dl>
                    ) : null}
                    <AssessmentEvidence report={report} result={result} onRefresh={onRefresh} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </BriefCard>

      <RisksPanel
        key={report.sessionId}
        risks={reportRisks(results)}
        onOpenAssessment={(id) => {
          setOpen((current) => new Set(current).add(id));
          document.getElementById(`assessment-${id}`)?.scrollIntoView({ block: "start" });
        }}
      />

      {complete && weighted && compositeScore !== null ? (
        <BriefCard aria-labelledby="made-up">
          <BriefCardTitle id="made-up" className="mb-4">How the {amount.format(compositeScore)} is made up</BriefCardTitle>
          <BriefParts
            label="What each assessment adds"
            rest={Math.max(0, 100 - compositeScore)}
            parts={results.map((result) => {
              const adds = (result.numericScore! * result.weight!) / 100;
              return { id: idOf(result), name: nameOf(result), size: Math.max(adds, 0.1), value: amount.format(adds) };
            })}
          />
        </BriefCard>
      ) : null}

      {highlights.length ? (
        <BriefCard aria-labelledby="highlights">
          <BriefCardTitle id="highlights">What they did well</BriefCardTitle>
          <ul className="mt-4 grid gap-5 sm:grid-cols-2">
            {highlights.map(({ title, evidence, from }, index) => (
              <li key={`${from}-${index}`}>
                <p className="font-semibold">{title}</p>
                <p className="text-[0.9375rem] text-muted-foreground">{from}</p>
                <p className="mt-1">{evidence}</p>
              </li>
            ))}
          </ul>
        </BriefCard>
      ) : null}
    </>
  );
}
