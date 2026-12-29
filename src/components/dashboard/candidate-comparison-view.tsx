"use client";
import { Fragment, useState, type ReactNode } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { AssessmentMark, BriefBar, BriefCallout, BriefCard, BriefRowLink } from "@/components/dashboard/brief/brief-ui";
import { CandidateFlag } from "@/components/dashboard/brief/candidate-row-parts";
import { buildCandidateScores } from "@/lib/hiring-manager/candidate-rows";
import {
  buildCandidateComparison,
  type BestDirection,
  type ComparisonAssessmentCell,
} from "@/lib/hiring-manager/candidate-comparison";
import { assessmentName } from "@/lib/hiring-manager/assessment-matching";
import { cn } from "@/lib/utils";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

const figure = (value: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value);

/** Full-width rows span every column, so their words stay in view while the table scrolls sideways. */
const pinned = "sticky left-0 max-w-[calc(100vw-6rem)] sm:max-w-[min(48rem,calc(100vw-30rem))]";

function Warnings({ items }: { items: readonly string[] }) {
  if (!items.length) return null;
  return (
    <ul className="mt-1.5 space-y-1" aria-label="Comparison warnings">
      {items.map((item) => (
        <li key={item} className="flex gap-2 text-[0.9375rem] font-medium text-warning">
          <AlertTriangle aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** The label sits beside the values, or on a row of its own above them on a phone. */
function Row({ label, columns, warnings = [], children }: { label: ReactNode; columns: number; warnings?: readonly string[]; children: ReactNode }) {
  return (
    <>
      <tr className="sm:hidden">
        <th colSpan={columns} scope="colgroup" className="pt-4 text-left text-[0.9375rem] font-medium text-muted-foreground">
          <div className={pinned}>{label}<Warnings items={warnings} /></div>
        </th>
      </tr>
      <tr>
        <th scope="row" className="sticky left-0 z-10 hidden w-52 border-b border-border bg-background py-4 pr-4 text-left align-middle font-medium sm:table-cell">
          {label}
          <Warnings items={warnings} />
        </th>
        {children}
      </tr>
    </>
  );
}

const BEST: Record<BestDirection, string> = { higher: "highest", lower: "fewest", none: "" };

function Cell({ best, direction = "higher", children }: { best: boolean; direction?: BestDirection; children: ReactNode }) {
  return (
    <td className={cn("border-b border-border py-3 pr-5 align-middle tabular-nums last:pr-0 sm:py-4", best && "font-semibold")}>
      {children}
      {best && BEST[direction] ? <span className="ml-1.5 text-[0.9375rem] font-normal text-muted-foreground">{BEST[direction]}</span> : null}
    </td>
  );
}

function ScoreCell({ cell, best }: { cell: ComparisonAssessmentCell; best: boolean }) {
  const { score, threshold } = cell;
  if (score === null) return <Cell best={false}><span className="text-muted-foreground">{cell.statusLabel}</span></Cell>;
  const below = cell.standardMet === false;
  return (
    <td className="border-b border-border py-3 pr-5 align-middle tabular-nums last:pr-0 sm:py-4">
      <span className={cn((best || below) && "font-semibold", below && "text-destructive")}>
        {figure(score)}
        {below ? <span className="sr-only">, not passed</span> : null}
      </span>
      {best ? <span className="ml-1.5 text-[0.9375rem] text-muted-foreground">highest</span> : null}
      <BriefBar
        className="mt-2.5 max-w-[11rem]"
        value={score}
        below={below}
        label={`${figure(score)} out of 100`}
      />
      {threshold === null ? null : <span className={cn("mt-1.5 block text-[0.875rem]", below ? "text-destructive" : "text-muted-foreground")}>{!below ? `Pass mark ${figure(threshold)}` : score < threshold ? `Below the pass mark of ${figure(threshold)}` : "Not passed, despite the score"}</span>}
    </td>
  );
}

export function CandidateComparisonView({
  reports,
  reportHref,
}: {
  reports: readonly HiringManagerCandidateReport[];
  /** Where each "Read report" link goes; left out in previews with no report page. */
  reportHref?: (report: HiringManagerCandidateReport) => string;
}) {
  const comparison = buildCandidateComparison(reports);
  const { candidates } = comparison;
  const columns = candidates.length;
  const differs = comparison.overall.warnings.length > 0 || comparison.assessments.some((row) => row.warnings.length > 0);
  /** The assessments whose finer measures are showing. */
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const toggle = (slug: string) => setOpened((now) => {
    const next = new Set(now);
    if (!next.delete(slug)) next.add(slug);
    return next;
  });

  return (
    <div className="space-y-5">
      {!comparison.sameCampaign ? (
        <BriefCallout title="You can't compare these scores">These candidates are from different campaigns.</BriefCallout>
      ) : differs ? (
        <BriefCallout title="Some rows don't compare like with like">Check the marked rows before you rely on them.</BriefCallout>
      ) : null}

      <BriefCard className="relative overflow-x-auto">
        <table className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth: `max(20rem, ${columns * 10}rem)` }}>
          <caption className="sr-only">Candidate comparison, one column per candidate</caption>
          <thead>
            <tr>
              <td className="sticky left-0 z-10 hidden w-52 bg-background sm:table-cell" />
              {candidates.map((candidate, index) => {
                const report = reports[index];
                return (
                  <th key={candidate.sessionId} scope="col" className="pb-2 pr-5 text-left align-top last:pr-0">
                    <span className="block break-words text-[1.0625rem] font-semibold">{candidate.name}</span>
                    <span className="block text-[0.9375rem] font-normal text-muted-foreground">{candidate.decisionLabel}</span>
                    {candidate.complete ? null : <span className="block text-[0.9375rem] font-normal text-muted-foreground">{candidate.progressLabel}</span>}
                    {reportHref && report ? <BriefRowLink href={reportHref(report)} about={candidate.name}>Read report</BriefRowLink> : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <Row label="Overall score" columns={columns} warnings={comparison.overall.warnings}>
              {comparison.overall.values.map((value, index) => (
                <Cell key={candidates[index]?.sessionId} best={comparison.overall.best.includes(index)}>
                  {value === null ? <span className="text-muted-foreground">Not ready</span> : <span className="text-[1.25rem] font-semibold">{figure(value)}</span>}
                </Cell>
              ))}
            </Row>
            {comparison.assessments.map((row) => {
              const weight = row.cells[0]?.weight;
              const sameWeight = typeof weight === "number" && row.cells.every((cell) => cell.weight === weight);
              const name = assessmentName(row.title);
              const open = opened.has(row.slug);
              return (
                <Fragment key={row.slug}>
                  <Row
                    columns={columns}
                    warnings={row.warnings}
                    label={
                      <>
                        <span className="flex items-center gap-2 font-semibold"><AssessmentMark name={name} />{name}</span>
                        {sameWeight ? <span className="block text-[0.875rem] font-normal text-muted-foreground">Counts for {figure(weight)}%</span> : null}
                        {row.metrics.length ? (
                          <button type="button" aria-expanded={open} onClick={() => toggle(row.slug)} className="mt-0.5 inline-flex min-h-9 items-center gap-1 rounded-md text-[0.875rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            {open ? "Hide detail" : "Show detail"}<span className="sr-only"> for {name}</span>
                            <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
                          </button>
                        ) : null}
                      </>
                    }
                  >
                    {row.cells.map((cell, index) => <ScoreCell key={candidates[index]?.sessionId} cell={cell} best={row.scoreBest.includes(index)} />)}
                  </Row>
                  {open ? row.metrics.map((metric) => (
                    <Row key={metric.key} label={<span className="font-normal text-muted-foreground sm:block sm:pl-[1.125rem]">{metric.label}</span>} columns={columns}>
                      {metric.cells.map((cell, index) => (
                        <Cell key={candidates[index]?.sessionId} best={metric.best.includes(index)} direction={metric.direction}>{cell.display}</Cell>
                      ))}
                    </Row>
                  )) : null}
                </Fragment>
              );
            })}
            <Row label="To check" columns={columns}>
              {reports.map((report) => (
                <Cell key={report.sessionId} best={false}>
                  <CandidateFlag
                    scores={buildCandidateScores(
                      { ...report.campaign, assessmentStack: report.campaign.assessmentStack.length ? report.campaign.assessmentStack : report.results.map(({ assessment }) => assessment) },
                      report.results,
                    )}
                  />
                </Cell>
              ))}
            </Row>
            <Row label="Pass marks met" columns={columns}>
              {comparison.standards.values.map((value, index) => (
                <Cell key={candidates[index]?.sessionId} best={false}>{value.met} of {value.total}</Cell>
              ))}
            </Row>
            <Row label="Points to explore" columns={columns}>
              {comparison.risks.values.map((value, index) => (
                <Cell key={candidates[index]?.sessionId} best={comparison.risks.best.includes(index)} direction="lower">{value}</Cell>
              ))}
            </Row>
          </tbody>
        </table>
        <p className="mt-5 text-[0.9375rem] text-muted-foreground">
          Red means they didn&apos;t pass. Points to explore aren&apos;t fails.
        </p>
      </BriefCard>
    </div>
  );
}
