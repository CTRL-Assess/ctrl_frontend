"use client";
import { Fragment, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { BriefBar, BriefCallout, BriefCard, BriefRowLink } from "@/components/dashboard/brief/brief-ui";
import { CandidateFlag } from "@/components/dashboard/brief/candidate-row-parts";
import { buildCandidateScores } from "@/lib/hiring-manager/candidate-rows";
import {
  buildCandidateComparison,
  type BestDirection,
  type ComparisonAssessmentCell,
} from "@/lib/hiring-manager/candidate-comparison";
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
        <th scope="row" className="sticky left-0 z-10 hidden w-52 border-b border-border bg-card py-4 pr-4 text-left align-middle font-medium sm:table-cell">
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
        {below ? <span className="sr-only">, below the standard</span> : null}
      </span>
      {best ? <span className="ml-1.5 text-[0.9375rem] text-muted-foreground">highest</span> : null}
      <BriefBar
        className="mt-2.5 max-w-[11rem]"
        value={score}
        standard={threshold}
        below={below}
        label={`${figure(score)} out of 100${threshold === null ? "" : `, the standard is ${figure(threshold)}`}`}
      />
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
  const standards = new Set(
    comparison.assessments.flatMap(({ cells }) => cells.map(({ threshold }) => threshold)).filter((value): value is number => value !== null),
  );

  return (
    <div className="space-y-5">
      {!comparison.sameCampaign ? (
        <BriefCallout title="You can't compare these scores">These candidates are from different campaigns.</BriefCallout>
      ) : differs ? (
        <BriefCallout title="Some rows don't compare like with like">Check the marked rows before you rely on them.</BriefCallout>
      ) : null}

      <BriefCard className="overflow-x-auto">
        <table className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth: `max(20rem, ${columns * 10}rem)` }}>
          <caption className="sr-only">Candidate comparison, one column per candidate</caption>
          <thead>
            <tr>
              <td className="sticky left-0 z-10 hidden w-52 bg-card sm:table-cell" />
              {candidates.map((candidate, index) => {
                const report = reports[index];
                return (
                  <th key={candidate.sessionId} scope="col" className="pb-2 pr-5 text-left align-top last:pr-0">
                    <span className="block break-words text-[1.1875rem] font-semibold">{candidate.name}</span>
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
                  {value === null ? <span className="text-muted-foreground">Not ready</span> : <span className="text-[1.5rem] font-semibold">{figure(value)}</span>}
                </Cell>
              ))}
            </Row>
            <Row label="Standards met" columns={columns}>
              {comparison.standards.values.map((value, index) => (
                <Cell key={candidates[index]?.sessionId} best={false}>{value.met} of {value.total}</Cell>
              ))}
            </Row>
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
            <Row label="Points to explore" columns={columns}>
              {comparison.risks.values.map((value, index) => (
                <Cell key={candidates[index]?.sessionId} best={comparison.risks.best.includes(index)} direction="lower">{value}</Cell>
              ))}
            </Row>

            {comparison.assessments.map((row) => {
              const weight = row.cells[0]?.weight;
              const sameWeight = typeof weight === "number" && row.cells.every((cell) => cell.weight === weight);
              return (
                <Fragment key={row.slug}>
                  <tr>
                    <th colSpan={columns + 1} scope="colgroup" className={cn("border-b border-border bg-muted px-3 py-2.5 text-left font-semibold", row.warnings.length > 0 && "bg-[hsl(var(--brief-callout))]")}>
                      <div className={pinned}>
                        {row.title}{sameWeight ? `, ${figure(weight)}%` : ""}
                        <Warnings items={row.warnings} />
                      </div>
                    </th>
                  </tr>
                  <Row label="Score" columns={columns}>
                    {row.cells.map((cell, index) => <ScoreCell key={candidates[index]?.sessionId} cell={cell} best={row.scoreBest.includes(index)} />)}
                  </Row>
                  {row.metrics.map((metric) => (
                    <Row key={metric.key} label={metric.label} columns={columns}>
                      {metric.cells.map((cell, index) => (
                        <Cell key={candidates[index]?.sessionId} best={metric.best.includes(index)} direction={metric.direction}>{cell.display}</Cell>
                      ))}
                    </Row>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        <p className="mt-5 text-[0.9375rem] text-muted-foreground">
          {standards.size === 1 ? `The line on each bar is the standard, ${figure([...standards][0]!)}. ` : standards.size ? "The line on each bar is the standard. " : ""}
          Red scores are below it. Points to explore don&apos;t mean a candidate has failed.
        </p>
      </BriefCard>
    </div>
  );
}
