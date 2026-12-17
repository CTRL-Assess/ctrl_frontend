"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAssessmentUiPlugin } from "@/assessments/plugins/registry";
import { AssessmentReportBreakdown } from "@/assessments/plugins/report";
import { CandidateResponses } from "@/assessments/plugins/report/candidate-responses";
import { REPORT_VERSION } from "@/lib/assessment-report-contract";
import { reportStatus } from "@/lib/hiring-manager/report-presentation";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

type ReportResult = HiringManagerCandidateReport["results"][number];
export type EvidenceUrl = ComponentProps<typeof CandidateResponses>["evidenceUrl"];

const figure = (value: unknown) => typeof value === "number" && Number.isFinite(value)
  ? new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value)
  : typeof value === "string" ? value : "—";

/**
 * Lockdown signals for one assessment, kept apart from the score. Flags point
 * at a page that sent no visibility report or reported itself hidden: possible
 * signs of a modified page, so they are shown for review, never scored.
 */
function IntegritySummary({ result }: { result: ReportResult }) {
  const signals = result.integritySignals;
  if (result.integrityEventCount == null && !signals) return null;
  const counts = [
    result.integrityEventCount != null ? `${result.integrityEventCount} monitoring event${result.integrityEventCount === 1 ? "" : "s"}` : null,
    signals ? `${signals.focusViolations} counted focus violation${signals.focusViolations === 1 ? "" : "s"}` : null,
    signals ? `${signals.networkDrops} connection drop${signals.networkDrops === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  return <div className="space-y-2">
    <p className="text-xs text-muted-foreground">Integrity: {counts.join(" · ")}. Reviewed separately from assessment performance.</p>
    {signals && signals.flags.length > 0 && <ul aria-label="Integrity flags for review" className="space-y-1 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
      {signals.flags.map((flag) => <li key={flag} className="flex gap-2"><AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />{flag}</li>)}
    </ul>}
  </div>;
}

/**
 * On-screen detail behind the one-page summary: headline metrics, the
 * per-assessment breakdown, candidate responses and integrity signals.
 * Hidden when printing, so the printed report stays one page.
 */
export function CandidateReportDrillDown({ report, onRefresh, evidenceUrl }: {
  report: HiringManagerCandidateReport;
  onRefresh: () => void;
  evidenceUrl?: EvidenceUrl;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  useEffect(() => setExpanded(new Set()), [report.sessionId]);
  const results = report.results;
  const observations = results.flatMap((result) => {
    const insights = result.metrics?.insights;
    return Array.isArray(insights)
      ? insights
        .filter((item) => item?.kind === "explore" && typeof item.evidence === "string")
        .map((item) => ({ ...item, assessment: result.title ?? result.assessment, assessmentId: result.campaignAssessmentId ?? result.id }))
      : [];
  });

  if (!results.length) return null;

  return <section aria-labelledby="assessment-detail-title" className="space-y-4 rounded-lg border border-border bg-card p-5 print:hidden">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 id="assessment-detail-title" className="text-lg font-semibold">Assessment detail</h2>
        <p className="text-xs text-muted-foreground">The evidence behind each score. Not included when the report is printed.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" className="min-h-11" onClick={() => setExpanded(new Set(results.map((result) => result.campaignAssessmentId ?? result.id)))}>Expand all</Button>
        <Button variant="ghost" className="min-h-11" disabled={!expanded.size} onClick={() => setExpanded(new Set())}>Collapse all</Button>
      </div>
    </div>

    {observations.length > 0 && <div className="space-y-3 rounded-md bg-muted/40 p-4">
      <h3 className="text-sm font-semibold">Areas to explore</h3>
      <ul className="space-y-3">{observations.map((item, index) => <li key={`${item.assessmentId}-${item.id}-${index}`} className="text-sm">
        <button className="min-h-11 text-left font-medium underline decoration-border underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" onClick={() => {
          setExpanded((current) => new Set(current).add(item.assessmentId));
          document.getElementById(`assessment-${item.assessmentId}`)?.scrollIntoView({ block: "start" });
        }}>{item.assessment} · {item.title}</button>
        <p className="leading-relaxed text-muted-foreground">{item.evidence}</p>
        {typeof item.question === "string" && <p className="mt-1 text-xs">Suggested question: {item.question}</p>}
      </li>)}</ul>
    </div>}

    {results.map((result) => {
      const id = result.campaignAssessmentId ?? result.id;
      const plugin = getAssessmentUiPlugin(result.assessment);
      const open = expanded.has(id);
      const scored = result.assessmentStatus === "completed";
      const supported = plugin && result.metrics?.reportVersion === REPORT_VERSION && Array.isArray(result.metrics?.competencyScores);
      return <article id={`assessment-${id}`} key={id} className="scroll-mt-4 overflow-hidden rounded-lg border border-border">
        <h3><button aria-expanded={open} aria-controls={`breakdown-${id}`} className="flex min-h-16 w-full items-start justify-between gap-3 p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]" onClick={() => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; })}>
          <span className="min-w-0 space-y-1">
            <span className="block text-base font-semibold">{result.title ?? plugin?.title ?? result.assessment}</span>
            <span className="block text-xs font-normal text-muted-foreground">{reportStatus(result)}</span>
          </span>
          <ChevronDown aria-hidden="true" className={`mt-1 h-4 w-4 shrink-0 ${open ? "rotate-180" : ""}`} />
        </button></h3>
        <dl className="grid grid-cols-1 gap-3 px-4 pb-4 sm:grid-cols-3">
          {(plugin?.headlineMetrics ?? []).slice(0, 3).map((metric) => {
            const value = scored ? result.metrics?.[metric.key] : null;
            const maximum = metric.maximumKey ? result.metrics?.[metric.maximumKey] : null;
            return <div key={metric.key} className="flex items-baseline justify-between gap-2 text-sm sm:block"><dt className="text-xs text-muted-foreground">{metric.label}</dt><dd className="mt-1 font-medium tabular-nums">{figure(value)}{value != null ? maximum != null ? ` / ${figure(maximum)}` : metric.suffix ?? "" : ""}</dd></div>;
          })}
        </dl>
        {open && <div id={`breakdown-${id}`} className="space-y-5 border-t border-border p-4">
          {scored && supported
            ? <AssessmentReportBreakdown slug={result.assessment} result={result} />
            : <p className="text-sm text-muted-foreground">{scored ? "Detailed evidence unavailable for this report version. The recorded score is shown above." : result.assessmentStatus === "marking-failed" ? "Marking could not be completed. This is a technical issue, not a failed assessment." : result.metrics?.scoringStalled ? "Marking is delayed and will retry. This report will refresh when the result is ready." : `Status: ${reportStatus(result)}. A scoring breakdown will appear when a result is available.`}</p>}
          <p className="text-xs text-muted-foreground">{result.metrics?.releaseVersion ? `Assessment version ${result.metrics.releaseVersion}. ` : ""}{result.metrics?.revision ? `Result revision ${result.metrics.revision}.` : ""}</p>
          <IntegritySummary result={result} />
          {scored && result.campaignAssessmentId && <CandidateResponses assignmentId={report.sessionId} result={result} onResultChanged={onRefresh} {...(evidenceUrl ? { evidenceUrl } : {})} />}
        </div>}
      </article>;
    })}
  </section>;
}
