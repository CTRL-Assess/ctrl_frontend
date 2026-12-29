"use client";

import type { ReactNode } from "react";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";
import { reportStatus } from "@/lib/hiring-manager/report-presentation";
import { CandidateReportDrillDown, type EvidenceUrl } from "./candidate-report-drill-down";

type Result = HiringManagerCandidateReport["results"][number];
const amount = (value: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value);

function highlights(result: Result) {
  // Only the separately approved public report field may be rendered here.
  const items = result.metrics?.publicHighlights;
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is { kind: "strength"; title: string; evidence: string } =>
    item?.kind === "strength" && typeof item.title === "string" && typeof item.evidence === "string"
  );
}

export function CandidateResultsView({ report, onRefresh, actions, evidenceUrl, viewer = "Hiring manager view", example = false, printOnly = false }: {
  report: HiringManagerCandidateReport;
  onRefresh: () => void;
  actions?: ReactNode;
  /** Passed to the responses panel in the drill-down. */
  evidenceUrl?: EvidenceUrl;
  /** Who it's for, printed at the top. */
  viewer?: string;
  /** Fictional demo data: shows the sample label and has no drill-down evidence. */
  example?: boolean;
  /** Only the page that prints. The screen shows the report another way. */
  printOnly?: boolean;
}) {
  const results = report.results;
  const complete = results.length > 0 && results.every((result) =>
    result.assessmentStatus === "completed" && typeof result.numericScore === "number" &&
    Number.isFinite(result.numericScore) && result.numericScore >= 0 && result.numericScore <= 100
  );
  const total = complete && typeof report.compositeScore === "number" && Number.isFinite(report.compositeScore)
    ? report.compositeScore : null;
  const selected = report.campaign.resolvedStackSummary?.assessments ?? [];
  const summary = results.flatMap((result) => highlights(result).map((item) => ({ ...item, assessment: result.title ?? result.assessment })));

  return <div className="candidate-report-v03 mx-auto max-w-4xl space-y-5 print:max-w-none print:space-y-3">
    <header className="candidate-report-header">
      <div className="candidate-report-brand">
        <div className="candidate-report-wordmark">CTRL<span>CANDIDATE INSIGHT</span></div>
        <p>Confidential · {viewer}<br />Report presentation v0.3</p>
      </div>
      {example ? <p className="candidate-report-sample">FICTIONAL EXAMPLE · REPORT DESIGN FOR REVIEW</p> : null}
      <div className="candidate-report-identity">
        <div>
          <p className="candidate-report-eyebrow">Candidate report</p>
          <h1 className="break-words text-2xl font-semibold sm:text-3xl">{report.candidate.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{report.campaign.name} · {report.campaign.role}</p>
          <p className="mt-2 text-xs text-muted-foreground">{selected.length ? `${selected.length} selected assessments · Assessments last changed ${new Date(report.campaign.resolvedStackSummary!.resolvedAt).toLocaleDateString("en-GB")}` : "Assessments not confirmed yet"}</p>
        </div>
        <span className={`candidate-report-status ${complete ? "is-complete" : "is-pending"}`}>{complete ? "Results complete" : "Results pending"}</span>
      </div>
    </header>

    <section aria-label="Overall result" className="candidate-report-overview grid gap-4 rounded-lg p-5 sm:grid-cols-[minmax(0,1fr)_2fr] print:p-4">
      <div>
        <h2 className="candidate-report-eyebrow">Weighted overall score</h2>
        <p className="mt-2 text-4xl font-semibold tabular-nums text-primary">{total === null ? "Pending" : `${amount(total)} / 100`}</p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{total === null ? "You'll see the overall result once every assessment has a final score and the assessment and scoring versions are confirmed." : "Worked out from the assessment scores and the campaign's weights. Figures are rounded."}</p>
      </div>
      <div>
        <h2 className="text-sm font-semibold">Selected assessments</h2>
        {selected.length ? <div className="candidate-report-weight-bar mt-3 flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Selected assessment weights: ${selected.map((item) => `${item.displayName} ${amount(item.weight)}%`).join(", ")}`}>{selected.map((item) => <span key={item.documentId} style={{ width: `${item.weight}%` }} />)}</div> : null}
        <p className="mt-3 text-sm text-muted-foreground">{results.filter((result) => result.assessmentStatus === "completed").length} of {results.length} selected assessments complete</p>
      </div>
    </section>

    <section aria-labelledby="assessment-results-title" className="rounded-lg border border-border bg-card p-5 print:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="assessment-results-title" className="text-lg font-semibold">Assessment results</h2>
        {results.length ? <p className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-0.5 rounded bg-foreground/70" />Pass mark</span>
          <span>{results.filter((result) => result.passed === true).length} of {results.length} standards met</span>
        </p> : null}
      </div>
      {results.length ? <table className="mt-3 w-full border-collapse text-sm">
        <caption className="sr-only">Score, standard, campaign weight and weighted contribution for each assessment</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">Assessment</th>
            <th scope="col" className="w-[45%] py-2 pr-3 font-medium sm:w-[38%]">Score</th>
            <th scope="col" className="hidden w-16 py-2 pr-3 text-right font-medium sm:table-cell">Weight</th>
            <th scope="col" className="hidden w-24 py-2 text-right font-medium sm:table-cell">Contribution</th>
          </tr>
        </thead>
        <tbody>{results.map((result) => {
          const scored = result.assessmentStatus === "completed" && typeof result.numericScore === "number" && Number.isFinite(result.numericScore);
          const score = scored ? Math.max(0, Math.min(100, result.numericScore!)) : null;
          const weight = typeof result.weight === "number" && Number.isFinite(result.weight) ? result.weight : null;
          const threshold = typeof result.metrics?.configuredThreshold === "number" && Number.isFinite(result.metrics.configuredThreshold)
            ? Math.max(0, Math.min(100, result.metrics.configuredThreshold)) : null;
          const tone = !scored ? "pending" : result.passed === false ? "below" : result.passed === true ? "met" : "neutral";
          const tag = {
            met: "bg-[#e7f1eb] text-[#2b5c48]",
            below: "bg-[#fbf0d9] text-[#79531c]",
            pending: "bg-muted text-muted-foreground",
            neutral: "bg-muted text-foreground",
          }[tone];
          return <tr key={result.campaignAssessmentId ?? result.id} className="border-b border-border last:border-b-0">
            <th scope="row" className="py-3 pr-3 text-left align-top font-normal">
              <span className="block font-semibold leading-snug">{result.title ?? result.assessment}</span>
              <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className={`rounded-full px-2 py-0.5 font-medium ${tag}`}>{reportStatus(result)}</span>
                {typeof result.metrics?.releaseVersion === "string" ? <span>v{result.metrics.releaseVersion}</span> : null}
              </span>
              <span className="mt-1 block text-xs tabular-nums text-muted-foreground sm:hidden">{weight === null ? "No weight" : `${amount(weight)}% weight`}{score !== null && weight !== null ? ` · contributes ${amount(result.numericScore! * weight / 100)}` : ""}</span>
            </th>
            <td className="py-3 pr-3 align-top">
              {score === null ? <span className="text-muted-foreground">Waiting for result</span> : <>
                <span className="font-semibold tabular-nums">{amount(result.numericScore!)}</span><span className="whitespace-nowrap text-xs text-muted-foreground"> / 100{threshold !== null ? ` · pass ${amount(threshold)}` : ""}</span>
                <span role="img" aria-label={`${amount(score)} out of 100${threshold !== null ? `, pass mark ${amount(threshold)}` : ""}`} className="relative mt-1.5 block h-2 rounded-full bg-muted">
                  <span className={`absolute inset-y-0 left-0 rounded-full ${tone === "below" ? "bg-[#c98a2b]" : "bg-[#337caa]"}`} style={{ width: `${score}%` }} />
                  {threshold !== null ? <span aria-hidden="true" className="absolute -top-1 h-4 w-0.5 rounded bg-foreground/70" style={{ left: `calc(${threshold}% - 1px)` }} /> : null}
                </span>
              </>}
            </td>
            <td className="hidden py-3 pr-3 text-right align-top tabular-nums sm:table-cell">{weight === null ? "—" : `${amount(weight)}%`}</td>
            <td className="hidden py-3 text-right align-top font-medium tabular-nums sm:table-cell">{score !== null && weight !== null ? amount(result.numericScore! * weight / 100) : "—"}</td>
          </tr>;
        })}</tbody>
        <tfoot>
          <tr className="border-t-2 border-border">
            <th scope="row" className="pt-3 pr-3 text-left text-sm font-semibold">Weighted overall</th>
            <td className="hidden sm:table-cell" colSpan={2} />
            <td className="pt-3 text-right text-base font-semibold tabular-nums text-primary">{total === null ? "Pending" : `${amount(total)} / 100`}</td>
          </tr>
        </tfoot>
      </table> : <p className="mt-3 text-sm text-muted-foreground">No assessments are assigned to this candidate.</p>}
    </section>

    <section aria-labelledby="highlights-title" className="rounded-lg border border-border bg-card p-5 print:p-4">
      <h2 id="highlights-title" className="text-lg font-semibold">Evidence highlights</h2>
      {summary.length ? <ul className="mt-3 grid gap-3 sm:grid-cols-2">{summary.map((item, index) => <li key={`${item.assessment}-${index}`} className="border-l-2 border-primary pl-3 text-sm"><p className="font-semibold">{item.title}</p><p className="text-xs text-muted-foreground">{item.assessment}</p><p className="mt-1 leading-5">{item.evidence}</p></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">This report has no approved evidence highlights.</p>}
    </section>
    <footer className="rounded-lg bg-muted/60 p-4 text-xs leading-5 text-muted-foreground print:p-2">
      Only compare candidates who took the same assessments, with the same weights and scoring
      versions. This result isn&apos;t a recommendation to hire. Report presentation v0.3.
    </footer>
    {example || printOnly ? null : <CandidateReportDrillDown report={report} onRefresh={onRefresh} evidenceUrl={evidenceUrl} />}
    {actions ? <div className="print:hidden">{actions}</div> : null}
  </div>;
}
