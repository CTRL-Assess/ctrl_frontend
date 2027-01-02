"use client";

import { useCallback, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { CandidateResponses } from "@/assessments/plugins/report/candidate-responses";
import { ShowEverything } from "@/assessments/plugins/report/fold";
import { getAssessmentUiPlugin } from "@/assessments/plugins/registry";
import { AssessmentMark, BriefBar } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, headerQuietClass, PageTabs } from "@/components/dashboard/brief/page-header";
import { AssessmentEvidence, figure, hasBreakdown, type EvidenceUrl } from "@/components/dashboard/candidate-report-drill-down";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { againstPassMark, amount, finite, isMarked, resultId, resultName, whatItAdds, type ReportResult } from "@/lib/hiring-manager/report-facts";
import { cn } from "@/lib/utils";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

/** Which assessment is open. It's kept while the pop-up closes, so it doesn't empty as it fades. */
export function useAssessmentPopup() {
  const [shown, setShown] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const show = useCallback((id: string) => {
    opener.current = document.activeElement as HTMLElement | null;
    setShown(id);
    setOpen(true);
  }, []);
  return { shown, open, show, setShown, setOpen, opener };
}

/** Everything behind one score, with the assessments before and after it a click away. */
export function AssessmentPopup({ popup, report, onRefresh, evidenceUrl }: {
  popup: ReturnType<typeof useAssessmentPopup>;
  report: HiringManagerCandidateReport;
  onRefresh: () => void;
  /** Where their answers come from. Left out, the hiring manager's own. */
  evidenceUrl?: EvidenceUrl;
}) {
  const chosen = report.results.find((result) => resultId(result) === popup.shown);
  return (
    <Dialog open={popup.open} onOpenChange={popup.setOpen}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          popup.opener.current?.focus();
        }}
        className="flex h-dvh max-h-dvh max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-card p-0 text-card-foreground print:hidden sm:h-[min(53rem,92dvh)] sm:w-[calc(100%-3rem)] sm:max-w-[60rem] sm:rounded-2xl sm:border [&>button]:hidden"
      >
        {chosen ? <AssessmentDetail report={report} result={chosen} onRefresh={onRefresh} evidenceUrl={evidenceUrl} onOpen={popup.setShown} onClose={() => popup.setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function AssessmentDetail({ report, result, onRefresh, evidenceUrl, onOpen, onClose }: { report: HiringManagerCandidateReport; result: ReportResult; onRefresh: () => void; evidenceUrl?: EvidenceUrl; onOpen: (id: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"result" | "answers">("result");
  const { results } = report;
  const at = results.indexOf(result);
  const [before, after] = [results[at - 1], results[at + 1]];
  const name = resultName(result);
  const marked = isMarked(result);
  const score = marked ? finite(result.numericScore) : null;
  const mark = finite(result.metrics?.configuredThreshold);
  const below = marked && result.passed === false;
  const adds = whatItAdds(result);
  const hasAnswers = result.assessmentStatus === "completed" && Boolean(result.campaignAssessmentId);
  // Moving to another assessment keeps the tab, if it has one.
  const view = hasAnswers ? tab : "result";
  // The full breakdown has these already.
  const figures = marked && !hasBreakdown(result)
    ? (getAssessmentUiPlugin(result.assessment)?.headlineMetrics ?? []).filter(({ key }) => result.metrics?.[key] != null)
    : [];
  return (
    <>
      <div className="shrink-0 border-b border-border px-4 pt-4 sm:px-8 sm:pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 pb-5">
            <DialogTitle className="flex items-center gap-2.5 break-words text-[1.5rem] leading-tight tracking-[-0.015em]"><AssessmentMark name={name} className="h-3.5 w-3.5 rounded" />{name}</DialogTitle>
            <DialogDescription className="mt-1 text-[0.9375rem]">{report.candidate.name}{results.length > 1 ? `, assessment ${at + 1} of ${results.length}` : ""}</DialogDescription>
          </div>
          <DialogClose className="-mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Close"><X className="h-5 w-5" aria-hidden="true" /></DialogClose>
        </div>
        {score === null ? null : (
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 pb-5">
            <p className={cn("text-[3rem] font-semibold leading-none tracking-[-0.025em] tabular-nums", below && "text-destructive")}>{Math.round(score)}</p>
            <div>
              <BriefBar key={resultId(result)} value={score} below={below} label={`${amount(score)} out of 100`} />
              <p className="mt-2.5 flex flex-wrap justify-between gap-x-6 text-[0.9375rem]">
                {mark === null ? null : <span className={cn("font-semibold", below && "text-destructive")}>{againstPassMark(result)}{result.passed === score >= mark ? ` of ${amount(mark)}` : ""}</span>}
                {adds && adds.weight < 100 ? <span className="text-muted-foreground">Adds {amount(adds.adds)} of {amount(adds.weight)} to the overall score</span> : null}
              </p>
            </div>
          </div>
        )}
        {hasAnswers ? (
          <PageTabs label="What to see" className="-mb-px border-b-0" value={view} onChange={setTab} choices={[{ id: "result", label: "Result" }, { id: "answers", label: "Candidate's answers" }]} />
        ) : null}
      </div>
      <div key={`${resultId(result)}-${view}`} tabIndex={0} role="region" aria-label={view === "answers" ? "Candidate's answers" : "Result"} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-8 sm:py-7">
        {view === "answers" ? (
          <CandidateResponses assignmentId={report.sessionId} result={result} onResultChanged={onRefresh} evidenceUrl={evidenceUrl} showAtOnce />
        ) : (
          <div className="ctrl-breakdown space-y-7 [&_[data-score-summary]+*]:!mt-0 [&_[data-score-summary]]:hidden">
            {figures.length ? (
              <dl className="flex flex-wrap gap-x-10 gap-y-4">
                {figures.map((metric) => {
                  const maximum = metric.maximumKey ? result.metrics?.[metric.maximumKey] : null;
                  return (
                    <div key={metric.key}>
                      <dt className="text-[0.9375rem] text-muted-foreground">{metric.label}</dt>
                      <dd className="font-semibold tabular-nums">{figure(result.metrics?.[metric.key])}{maximum == null ? metric.suffix ?? "" : ` of ${figure(maximum)}`}</dd>
                    </div>
                  );
                })}
              </dl>
            ) : null}
            <ShowEverything.Provider value={true}>
              <AssessmentEvidence report={report} result={result} onRefresh={onRefresh} answers={false} />
            </ShowEverything.Provider>
          </div>
        )}
      </div>
      {results.length > 1 ? (
        <div role="group" aria-label="Move between assessments" className="grid shrink-0 grid-cols-2 items-center gap-3 border-t border-border px-4 py-3 sm:flex sm:justify-between sm:px-8 sm:py-4">
          {/* It stays in place on the first one, so the keyboard doesn't lose its spot. */}
          <button type="button" aria-disabled={!before} onClick={() => before && onOpen(resultId(before))} className={cn(headerQuietClass, "min-w-0 !px-3 aria-disabled:pointer-events-none aria-disabled:opacity-0")}>
            <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0">{before ? <><span className="max-sm:sr-only">Previous: </span>{resultName(before)}</> : "This is the first"}</span>
          </button>
          <button type="button" onClick={() => (after ? onOpen(resultId(after)) : onClose())} className={cn(headerMainClass, "min-w-0 !px-4")}>
            <span className="min-w-0">{after ? <><span className="max-sm:sr-only">Next: </span>{resultName(after)}</> : "Done"}</span>{after ? <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
          </button>
        </div>
      ) : null}
    </>
  );
}
