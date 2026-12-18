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

export function CandidateResultsView({ report, onRefresh, actions, evidenceUrl, example = false }: {
  report: HiringManagerCandidateReport;
  onRefresh: () => void;
  actions?: ReactNode;
  /** Passed to the responses panel in the drill-down. */
  evidenceUrl?: EvidenceUrl;
  /** Fictional demo data: shows the sample label and has no drill-down evidence. */
  example?: boolean;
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
        <p>Confidential · Hiring-manager view<br />Report presentation v0.3</p>
      </div>
      {example ? <p className="candidate-report-sample">FICTIONAL EXAMPLE · REPORT DESIGN FOR REVIEW</p> : null}
      <div className="candidate-report-identity">
        <div>
          <p className="candidate-report-eyebrow">Candidate report</p>
          <h1 className="break-words text-2xl font-semibold sm:text-3xl">{report.candidate.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{report.campaign.name} · {report.campaign.role}</p>
          <p className="mt-2 text-xs text-muted-foreground">{selected.length ? `${selected.length} selected assessments · Campaign stack updated ${new Date(report.campaign.resolvedStackSummary!.resolvedAt).toLocaleDateString("en-GB")}` : "Assessment stack awaiting confirmation"}</p>
        </div>
        <span className={`candidate-report-status ${complete ? "is-complete" : "is-pending"}`}>{complete ? "Results complete" : "Results pending"}</span>
      </div>
    </header>

    <section aria-label="Overall result" className="candidate-report-overview grid gap-4 rounded-lg p-5 sm:grid-cols-[minmax(0,1fr)_2fr] print:p-4">
      <div>
        <h2 className="candidate-report-eyebrow">Weighted overall score</h2>
        <p className="mt-2 text-4xl font-semibold tabular-nums text-primary">{total === null ? "Pending" : `${amount(total)} / 100`}</p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{total === null ? "The overall result appears when every selected assessment has a valid final score and its stack and score versions are confirmed." : "Calculated from the selected assessment scores and campaign weights. Figures shown are rounded."}</p>
      </div>
      <div>
        <h2 className="text-sm font-semibold">Selected assessment stack</h2>
        {selected.length ? <div className="candidate-report-weight-bar mt-3 flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Selected assessment weights: ${selected.map((item) => `${item.displayName} ${amount(item.weight)}%`).join(", ")}`}>{selected.map((item) => <span key={item.documentId} style={{ width: `${item.weight}%` }} />)}</div> : null}
        <p className="mt-3 text-sm text-muted-foreground">{results.filter((result) => result.assessmentStatus === "completed").length} of {results.length} selected assessments complete</p>
      </div>
    </section>

    <section aria-labelledby="assessment-results-title" className="rounded-lg border border-border bg-card p-5 print:p-4">
      <h2 id="assessment-results-title" className="text-lg font-semibold">Assessment results</h2>
      {results.length ? <div className="mt-4 space-y-4">{results.map((result) => {
        const scored = result.assessmentStatus === "completed" && typeof result.numericScore === "number" && Number.isFinite(result.numericScore);
        const weight = typeof result.weight === "number" && Number.isFinite(result.weight) ? result.weight : null;
        return <article key={result.campaignAssessmentId ?? result.id} className="grid grid-cols-3 gap-2 border-t border-border pt-4 sm:grid-cols-[minmax(0,1fr)_6rem_5rem_6rem] sm:items-center">
          <div className="col-span-3 min-w-0 sm:col-span-1">
            <h3 className="font-semibold">{result.title ?? result.assessment}</h3>
            <p className="text-xs text-muted-foreground">{reportStatus(result)}{typeof result.metrics?.releaseVersion === "string" ? ` · Version ${result.metrics.releaseVersion}` : ""}</p>
            {scored ? <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${result.title ?? result.assessment} score`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={result.numericScore!}><div className="h-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, result.numericScore!))}%` }} /></div> : null}
          </div>
          <p className="text-sm tabular-nums sm:text-right">{scored ? `${amount(result.numericScore!)} / 100` : "—"}<span className="block text-xs text-muted-foreground">Score</span></p>
          <p className="text-sm tabular-nums sm:text-right">{weight === null ? "—" : `${amount(weight)}%`}<span className="block text-xs text-muted-foreground">Weight</span></p>
          <p className="text-sm tabular-nums sm:text-right">{scored && weight !== null ? amount(result.numericScore! * weight / 100) : "—"}<span className="block text-xs text-muted-foreground">Contribution</span></p>
        </article>;
      })}</div> : <p className="mt-3 text-sm text-muted-foreground">No assessments are assigned to this candidate.</p>}
    </section>

    <section aria-labelledby="highlights-title" className="rounded-lg border border-border bg-card p-5 print:p-4">
      <h2 id="highlights-title" className="text-lg font-semibold">Evidence highlights</h2>
      {summary.length ? <ul className="mt-3 grid gap-3 sm:grid-cols-2">{summary.map((item, index) => <li key={`${item.assessment}-${index}`} className="border-l-2 border-primary pl-3 text-sm"><p className="font-semibold">{item.title}</p><p className="text-xs text-muted-foreground">{item.assessment}</p><p className="mt-1 leading-5">{item.evidence}</p></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">No approved evidence highlights are available for this report.</p>}
    </section>
    <footer className="rounded-lg bg-muted/60 p-4 text-xs leading-5 text-muted-foreground print:p-2">
      Compare candidates only when their assessment stack, weights and score versions match. This weighted result is not a hiring recommendation. Report presentation v0.3.
    </footer>
    {example ? null : <CandidateReportDrillDown report={report} onRefresh={onRefresh} evidenceUrl={evidenceUrl} />}
    {actions ? <div className="print:hidden">{actions}</div> : null}
  </div>;
}
