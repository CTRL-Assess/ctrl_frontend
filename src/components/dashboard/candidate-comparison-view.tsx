"use client";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, Check, Trophy, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  buildCandidateComparison,
  type ComparisonAssessmentCell,
} from "@/lib/hiring-manager/candidate-comparison";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

const figure = (value: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value);

/**
 * Full-width rows (assessment titles, phone labels) span every column; pinning
 * their text keeps labels and warnings in view while the table scrolls sideways.
 */
const pinnedClass = "sticky left-3 max-w-[calc(100vw-5rem)] sm:left-4 sm:max-w-[min(48rem,calc(100vw-20rem))]";

function BestMark() {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-primary/15 px-1 py-0.5 align-middle text-[0.625rem] font-semibold uppercase tracking-wide text-primary">
      <Trophy aria-hidden="true" className="h-3 w-3" />
      Best
    </span>
  );
}

function Warnings({ items }: { items: readonly string[] }) {
  if (!items.length) return null;
  return (
    <ul className="mt-1.5 space-y-1" aria-label="Comparison warnings">
      {items.map((item) => (
        <li key={item} className="flex gap-1.5 text-xs font-normal normal-case tracking-normal text-foreground">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * One table row. The label sits in a sticky first column from `sm` up; on
 * phones it moves to a full-width caption row above the values so the
 * candidate columns keep the width.
 */
function Row({
  label,
  columns,
  warnings = [],
  children,
  emphasis = false,
  flagged: flaggedGroup = false,
}: {
  label: ReactNode;
  columns: number;
  warnings?: readonly string[];
  children: ReactNode;
  emphasis?: boolean;
  /** Part of an assessment group whose header carries a like-for-like warning. */
  flagged?: boolean;
}) {
  const flagged = warnings.length > 0;
  const edge = flagged || flaggedGroup ? "border-l-4 border-l-warning" : "";
  return (
    <>
      <tr className={cn("sm:hidden", flagged && "bg-warning/10")}>
        <th colSpan={columns} scope="colgroup" className={cn("px-3 pb-1 pt-3 text-left text-xs font-semibold text-muted-foreground", edge)}>
          <div className={pinnedClass}>
            {label}
            <Warnings items={warnings} />
          </div>
        </th>
      </tr>
      <tr className={cn("border-b border-border", emphasis && "bg-muted/30")}>
        <th
          scope="row"
          className={cn(
            "sticky left-0 z-10 hidden w-56 bg-card px-4 py-3 text-left align-top text-sm font-medium sm:table-cell",
            flagged && "bg-warning/10",
            edge,
          )}
        >
          {label}
          <Warnings items={warnings} />
        </th>
        {children}
      </tr>
    </>
  );
}

function Cell({ best, children }: { best: boolean; children: ReactNode }) {
  return (
    <td className={cn("px-3 py-3 align-top text-sm tabular-nums sm:px-4", best && "bg-primary/[0.07]")}>
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="min-w-0 flex-1">{children}</div>
        {best && <BestMark />}
      </div>
    </td>
  );
}

function ScoreWithPassMark({ cell }: { cell: ComparisonAssessmentCell }) {
  if (cell.score === null) return <span className="text-muted-foreground">{cell.statusLabel}</span>;
  const threshold = cell.threshold;
  const below = threshold !== null && cell.score < threshold;
  return (
    <span className="block">
      <span className="font-semibold">{figure(cell.score)}%</span>
      <span
        className="relative mt-1.5 block h-2 w-full max-w-[9rem] overflow-visible rounded-full bg-muted"
        role="img"
        aria-label={`Score ${figure(cell.score)}%${threshold !== null ? `, pass mark ${figure(threshold)}%` : ""}`}
      >
        <span
          className={cn("block h-full rounded-full", below ? "bg-warning" : "bg-success")}
          style={{ width: `${Math.min(100, Math.max(0, cell.score))}%` }}
        />
        {threshold !== null && (
          <span
            aria-hidden="true"
            className="absolute -top-1 h-4 w-0.5 rounded bg-foreground"
            style={{ left: `calc(${Math.min(100, Math.max(0, threshold))}% - 1px)` }}
          />
        )}
      </span>
      {threshold !== null && (
        <span className="mt-1 block text-xs font-normal text-muted-foreground">Pass mark {figure(threshold)}%</span>
      )}
    </span>
  );
}

function StandardCell({ cell }: { cell: ComparisonAssessmentCell }) {
  if (cell.standardMet === null) return <span className="text-muted-foreground">—</span>;
  return cell.standardMet ? (
    <span className="inline-flex items-center gap-1 font-medium text-success">
      <Check aria-hidden="true" className="h-4 w-4" />
      Standard met
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 font-medium text-destructive">
      <X aria-hidden="true" className="h-4 w-4" />
      Standard not met
    </span>
  );
}

export function CandidateComparisonView({
  reports,
  reportHref,
}: {
  reports: readonly HiringManagerCandidateReport[];
  /** Where each column's "Full report" link goes; omitted in previews with no report page. */
  reportHref?: (report: HiringManagerCandidateReport) => string;
}) {
  const comparison = buildCandidateComparison(reports);
  const { candidates } = comparison;
  const columns = candidates.length;
  const hasLikeForLikeIssue =
    !comparison.sameCampaign ||
    comparison.overall.warnings.length > 0 ||
    comparison.assessments.some((row) => row.warnings.length > 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {comparison.campaignNames.join(" · ")} · {columns} candidates. Only compare candidates who took the same assessments, with the same weights and scoring versions. We&apos;ve marked the rows where they differ.
      </p>

      {!comparison.sameCampaign && (
        <p role="alert" className="flex gap-2 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          These candidates are from different campaigns, so you can&apos;t compare their scores.
        </p>
      )}
      {comparison.sameCampaign && hasLikeForLikeIssue && (
        <p role="status" className="flex gap-2 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          Some rows don&apos;t compare like with like. Check the marked rows before you rely on
          them.
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[20rem] border-collapse" style={{ minWidth: `max(20rem, ${columns * 9}rem)` }}>
          <caption className="sr-only">Candidate comparison, one column per candidate</caption>
          <thead>
            <tr className="border-b border-border">
              <td className="sticky left-0 z-10 hidden w-56 bg-card px-4 py-3 sm:table-cell" />
              {candidates.map((candidate, index) => {
                const report = reports[index];
                return (
                  <th key={candidate.sessionId} scope="col" className="px-3 py-3 text-left align-top sm:px-4">
                    <span className="block break-words text-base font-semibold">{candidate.name}</span>
                    <span className="mt-1 block text-xs font-normal text-muted-foreground">{candidate.decisionLabel}</span>
                    <span className="block text-xs font-normal text-muted-foreground">{candidate.progressLabel}</span>
                    {reportHref && report && (
                      <Link
                        href={reportHref(report)}
                        className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        Full report
                        <span className="sr-only"> for {candidate.name}</span>
                        <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <Row label="Weighted overall score" columns={columns} warnings={comparison.overall.warnings} emphasis>
              {comparison.overall.values.map((value, index) => (
                <Cell key={candidates[index]?.sessionId} best={comparison.overall.best.includes(index)}>
                  {value === null ? (
                    <span className="text-muted-foreground">Results incomplete</span>
                  ) : (
                    <span className="text-xl font-semibold">
                      {figure(value)}
                      <span className="ml-0.5 text-xs font-normal text-muted-foreground">/100</span>
                    </span>
                  )}
                </Cell>
              ))}
            </Row>
            <Row label="Standards met" columns={columns} emphasis>
              {comparison.standards.values.map((value, index) => (
                <Cell key={candidates[index]?.sessionId} best={comparison.standards.best.includes(index)}>
                  <span className="font-semibold">
                    {value.met} of {value.total}
                  </span>
                </Cell>
              ))}
            </Row>
            <Row label="Areas to explore" columns={columns} emphasis>
              {comparison.risks.values.map((value, index) => (
                <Cell key={candidates[index]?.sessionId} best={comparison.risks.best.includes(index)}>
                  <span className="font-semibold">{value}</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {value === 1 ? "risk flagged" : "risks flagged"}
                  </span>
                </Cell>
              ))}
            </Row>

            {comparison.assessments.map((row) => (
              <Fragment key={row.slug}>
                <tr className={cn("border-b border-border bg-muted/50", row.warnings.length > 0 && "bg-warning/10")}>
                  <th
                    colSpan={columns + 1}
                    scope="colgroup"
                    className={cn("px-3 py-2 text-left text-sm font-semibold sm:px-4", row.warnings.length > 0 && "border-l-4 border-l-warning")}
                  >
                    <div className={pinnedClass}>
                      {row.title}
                      <Warnings items={row.warnings} />
                    </div>
                  </th>
                </tr>
                <Row label="Score" columns={columns} flagged={row.warnings.length > 0}>
                  {row.cells.map((cell, index) => (
                    <Cell key={candidates[index]?.sessionId} best={row.scoreBest.includes(index)}>
                      <ScoreWithPassMark cell={cell} />
                    </Cell>
                  ))}
                </Row>
                <Row label="Standard" columns={columns} flagged={row.warnings.length > 0}>
                  {row.cells.map((cell, index) => (
                    <Cell key={candidates[index]?.sessionId} best={false}>
                      <StandardCell cell={cell} />
                    </Cell>
                  ))}
                </Row>
                {row.metrics.map((metric) => (
                  <Row
                    key={metric.key}
                    label={
                      <>
                        {metric.label}
                        {metric.direction === "lower" && (
                          <span className="block text-xs font-normal text-muted-foreground">Lower is better</span>
                        )}
                      </>
                    }
                    columns={columns}
                    flagged={row.warnings.length > 0}
                  >
                    {metric.cells.map((cell, index) => (
                      <Cell key={candidates[index]?.sessionId} best={metric.best.includes(index)}>
                        {cell.display}
                      </Cell>
                    ))}
                  </Row>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        &ldquo;Best&rdquo; marks the strongest result in a row when candidates differ. Areas to
        explore are points to follow up. They don&apos;t mean a candidate has failed. Read the full
        reports before you decide.
      </p>
    </div>
  );
}
