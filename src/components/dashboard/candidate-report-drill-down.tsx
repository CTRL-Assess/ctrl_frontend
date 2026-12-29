"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { AlertTriangle, ArrowRight, ChevronDown, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAssessmentUiPlugin } from "@/assessments/plugins/registry";
import { AssessmentReportBreakdown } from "@/assessments/plugins/report";
import { CandidateResponses } from "@/assessments/plugins/report/candidate-responses";
import { PointList } from "@/assessments/plugins/report/points";
import { toPoint } from "@/lib/hiring-manager/report-points";
import { REPORT_VERSION } from "@/lib/assessment-report-contract";
import { assessmentName } from "@/lib/hiring-manager/assessment-matching";
import { reportStatus } from "@/lib/hiring-manager/report-presentation";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

export type ReportResult = HiringManagerCandidateReport["results"][number];
export type EvidenceUrl = ComponentProps<typeof CandidateResponses>["evidenceUrl"];

export const figure = (value: unknown) => typeof value === "number" && Number.isFinite(value)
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
    <p className="text-xs text-muted-foreground">Integrity: {counts.join(" · ")}. Look at this separately from the scores.</p>
    {signals && signals.flags.length > 0 && <ul aria-label="Integrity flags to check" className="space-y-1 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
      {signals.flags.map((flag) => <li key={flag} className="flex gap-2"><AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />{flag}</li>)}
    </ul>}
  </div>;
}

type Risk = { id?: unknown; title?: unknown; evidence: string; question?: unknown; assessment: string; assessmentId: string };

/** Insights the scorer marks as relative ("lowest dimension") are development areas, not risks. */
const isDevelopmentArea = (risk: Risk) => /\brelative\b/i.test(risk.evidence);

const groupRisks = (risks: Risk[]) => [...new Map(risks.map((risk) => [risk.assessmentId, risk.assessment])).entries()]
  .map(([assessmentId, assessment]) => ({ assessmentId, assessment, items: risks.filter((risk) => risk.assessmentId === assessmentId) }));

/** What the points to explore are called, and how many there are. */
function describeRisks(risks: Risk[]) {
  const development = risks.filter(isDevelopmentArea).length;
  const riskCount = risks.length - development;
  const groups = groupRisks(risks).length;
  const counts = [
    riskCount ? `${riskCount} risk${riskCount === 1 ? "" : "s"}` : null,
    development ? `${development} development area${development === 1 ? "" : "s"}` : null,
  ].filter(Boolean).join(" · ");
  return { riskCount, title: riskCount ? "Risks" : "Areas to develop", summary: `${counts} across ${groups} assessment${groups === 1 ? "" : "s"}` };
}

/** The scorer's "explore" insights, collapsed behind one toggle and grouped by assessment. */
function RisksPanel({ risks, onOpenAssessment }: { risks: Risk[]; onOpenAssessment: (assessmentId: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!risks.length) return null;
  const { riskCount, title, summary } = describeRisks(risks);

  return <div className="overflow-hidden rounded-xl border border-border bg-card">
    <button type="button" aria-expanded={open} aria-controls="report-risks" onClick={() => setOpen((value) => !value)} className="flex min-h-14 w-full items-center gap-3 px-4 sm:px-5 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]">
      <ShieldAlert className={`h-5 w-5 shrink-0 ${riskCount ? "text-warning" : "text-muted-foreground"}`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{title}</span>
        <span className="block text-xs text-muted-foreground">{summary}</span>
      </span>
      <span className="hidden text-xs font-medium text-muted-foreground sm:inline">{open ? "Hide" : "Show"}</span>
      <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <div id="report-risks" className="border-t border-border p-4 sm:px-5"><RiskGroups risks={risks} onOpenAssessment={onOpenAssessment} /></div>}
  </div>;
}

/** Each risk with its evidence and what to ask, under the assessment it came from. */
function RiskGroups({ risks, onOpenAssessment }: { risks: Risk[]; onOpenAssessment: (assessmentId: string) => void }) {
  return <div className="space-y-5">
      {groupRisks(risks).map((group) => <section key={group.assessmentId} aria-label={`${group.assessment} risks`} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.assessment} <span className="ml-1 rounded-full bg-muted px-2 py-0.5 tabular-nums normal-case tracking-normal">{group.items.length}</span></h3>
          <button type="button" onClick={() => onOpenAssessment(group.assessmentId)} className="inline-flex min-h-9 items-center gap-1 rounded text-xs font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">View breakdown <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
        <PointList className="md:grid-cols-2 md:gap-x-8" points={group.items.map(({ id, title, evidence, question }) => toPoint({ id: String(id ?? ""), kind: "explore", title: typeof title === "string" ? title : "Area to explore", evidence, ...(typeof question === "string" ? { question } : {}) }))} />
      </section>)}
  </div>;
}

/** The scorer's points to explore, with the assessment each one came from. */
function reportRisks(results: readonly ReportResult[]): Risk[] {
  return results.flatMap((result) => {
    const insights = result.metrics?.insights;
    return Array.isArray(insights)
      ? insights
        .filter((item) => item?.kind === "explore" && typeof item.evidence === "string")
        .map((item) => ({ ...item, assessment: assessmentName(result.title ?? result.assessment), assessmentId: result.campaignAssessmentId ?? result.id }))
      : [];
  });
}

/** Whether this result has the detailed evidence behind its score. */
export const hasBreakdown = (result: ReportResult) => Boolean(result.assessmentStatus === "completed" && getAssessmentUiPlugin(result.assessment)
  && result.metrics?.reportVersion === REPORT_VERSION && Array.isArray(result.metrics?.competencyScores));

/** What's behind one score: the marks, integrity signals and their answers. */
export function AssessmentEvidence({ report, result, onRefresh, evidenceUrl, answers = true }: {
  report: HiringManagerCandidateReport;
  result: ReportResult;
  onRefresh: () => void;
  evidenceUrl?: EvidenceUrl;
  /** False where the answers have a place of their own. */
  answers?: boolean;
}) {
  const scored = result.assessmentStatus === "completed";
  return <>
    {hasBreakdown(result)
      ? <AssessmentReportBreakdown slug={result.assessment} result={result} />
      : <p className="text-sm text-muted-foreground">{scored ? "This version of the report doesn't have the detailed evidence. The score is shown above." : result.assessmentStatus === "marking-failed" ? "We couldn't finish marking this. It's a technical problem, and the candidate hasn't failed." : result.metrics?.scoringStalled ? "Marking is taking longer than usual. We'll keep trying, and this report will update when the result is ready." : `Status: ${reportStatus(result)}. A scoring breakdown will appear when a result is available.`}</p>}
    <p className="text-xs text-muted-foreground">{result.metrics?.releaseVersion ? `Assessment version ${result.metrics.releaseVersion}. ` : ""}{result.metrics?.revision ? `Result revision ${result.metrics.revision}.` : ""}</p>
    <IntegritySummary result={result} />
    {answers && scored && result.campaignAssessmentId && <CandidateResponses assignmentId={report.sessionId} result={result} onResultChanged={onRefresh} {...(evidenceUrl ? { evidenceUrl } : {})} />}
  </>;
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
  const observations = reportRisks(results);

  if (!results.length) return null;

  return <section aria-labelledby="assessment-detail-title" className="space-y-4 rounded-lg border border-border bg-card p-5 print:hidden">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 id="assessment-detail-title" className="text-lg font-semibold">Assessment detail</h2>
        <p className="text-xs text-muted-foreground">What&apos;s behind each score. This part isn&apos;t printed.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" className="min-h-11" onClick={() => setExpanded(new Set(results.map((result) => result.campaignAssessmentId ?? result.id)))}>Expand all</Button>
        <Button variant="ghost" className="min-h-11" disabled={!expanded.size} onClick={() => setExpanded(new Set())}>Collapse all</Button>
      </div>
    </div>

    <RisksPanel key={report.sessionId} risks={observations} onOpenAssessment={(assessmentId) => {
      setExpanded((current) => new Set(current).add(assessmentId));
      document.getElementById(`assessment-${assessmentId}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    }} />

    {results.map((result) => {
      const id = result.campaignAssessmentId ?? result.id;
      const plugin = getAssessmentUiPlugin(result.assessment);
      const open = expanded.has(id);
      const scored = result.assessmentStatus === "completed";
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
          <AssessmentEvidence report={report} result={result} onRefresh={onRefresh} evidenceUrl={evidenceUrl} />
        </div>}
      </article>;
    })}
  </section>;
}
