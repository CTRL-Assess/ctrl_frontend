"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, Download } from "lucide-react";
import { asCompetencies } from "@/assessments/plugins/report/breakdown-common";
import { PointList } from "@/assessments/plugins/report/points";
import { getAssessmentUiPlugin } from "@/assessments/plugins/registry";
import { AssessmentMark, BriefBar, BriefFlag, BriefLoading, BriefParts } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, PageHeader } from "@/components/dashboard/brief/page-header";
import { overallParts } from "@/components/dashboard/brief/report-assessments";
import { interviewOutcome } from "@/components/dashboard/interviews/hiring-decision";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/hooks/use-auth";
import { useFirstDraw } from "@/hooks/use-first-draw";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { candidateReportHref } from "@/lib/hiring-manager/candidate-rows";
import { againstPassMark, amount, countErrors, errorsIn, finite, headline, isMarked, resultId, resultName, type ReportResult } from "@/lib/hiring-manager/report-facts";
import { pointsFrom } from "@/lib/hiring-manager/report-points";
import { cn } from "@/lib/utils";
import { HiringManagerPortalClientService, type HiringManagerCandidateReport as Report } from "@/services/hiring-manager-portal-client.service";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
const DECISIONS = { approved: "Passed on to recruitment", rejected: "Rejected", pending: "Not decided yet" } as const;

/** The whole report on a white page, as it will look when it's saved or printed. */
export function FullReportPage({ sessionId }: { sessionId: string }) {
  const firstDraw = useFirstDraw();
  const [report, setReport] = useState<Report | null>(() => (firstDraw ? null : HiringManagerPortalClientService.peekCandidateReport(sessionId)?.report ?? null));
  /** Whether this is the latest, so nobody sends an old one. */
  const [checked, setChecked] = useState(() => !firstDraw && (HiringManagerPortalClientService.peekCandidateReport(sessionId)?.isNew ?? false));
  const [error, setError] = useState<string | null>(null);
  const [withDecision, setWithDecision] = useState(false);
  const campaignId = useSearchParams().get("campaignId");
  const organization = useAuth().user?.roleOrganizationName;
  const tickId = useId();

  const load = useCallback(async (quiet = false) => {
    try {
      setReport(await HiringManagerPortalClientService.getCandidateReport(sessionId));
      setChecked(true);
      setError(null);
      return true;
    } catch (problem) {
      if (!quiet) setError(problem instanceof Error ? problem.message : "We couldn't load the report.");
      return false;
    }
  }, [sessionId]);
  useEffect(() => {
    const kept = HiringManagerPortalClientService.peekCandidateReport(sessionId);
    if (kept?.isNew) {
      setReport(kept.report);
      setChecked(true);
    } else void load();
  }, [load, sessionId]);
  usePortalReload(load);

  // Browsers name the file after the page.
  const fileName = report && `${report.candidate.name}, ${report.campaign.name}`;
  useEffect(() => {
    if (!fileName) return;
    const usual = document.title;
    const name = () => { document.title = fileName; };
    const restore = () => { document.title = usual; };
    window.addEventListener("beforeprint", name);
    window.addEventListener("afterprint", restore);
    return () => {
      restore();
      window.removeEventListener("beforeprint", name);
      window.removeEventListener("afterprint", restore);
    };
  }, [fileName]);

  const back = { href: candidateReportHref({ id: sessionId, campaignId: campaignId ?? report?.campaign.documentId ?? "" }), label: report?.candidate.name ?? "Candidate report" };
  return (
    <>
      <PageHeader title="Full report" back={back} lead="This is what you'll send. Their answers are left out, because they give away the questions.">
        {report ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label htmlFor={tickId} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[0.9375rem]">
              <Checkbox id={tickId} checked={withDecision} onCheckedChange={(on) => setWithDecision(on === true)} className="h-5 w-5 rounded border-input" />
              Add the hiring decision{report.interviews?.length ? " and interview result" : ""}
            </label>
            <button type="button" className={headerMainClass} disabled={!checked} onClick={() => window.print()}><Download className="h-4 w-4" aria-hidden="true" />Export</button>
          </div>
        ) : null}
      </PageHeader>
      {error ? <PortalAlert tone="error"><div role="alert"><p>{error}</p><Button variant="outline" className="mt-3" onClick={() => void load()}>Try again</Button></div></PortalAlert> : null}
      {report ? <FullReport report={report} organization={organization} withDecision={withDecision} /> : error ? null : <BriefLoading label="Loading the full report…" rows={6} />}
    </>
  );
}

function FullReport({ report, organization, withDecision }: { report: Report; organization?: string | null; withDecision: boolean }) {
  const { campaign, candidate, results, compositeScore } = report;
  const marked = results.filter(isMarked);
  const complete = results.length > 0 && marked.length === results.length;
  const parts = overallParts(report);
  const finishedAt = complete ? results.map(({ completedAt }) => completedAt).filter((at): at is string => Boolean(at)).sort().at(-1) : null;
  const outcome = interviewOutcome(report.interviews ?? []);
  return (
    <article aria-label={`Full report for ${candidate.name}`} className="ctrl-paper mx-auto max-w-[56rem] rounded-xl border border-border px-5 py-7 sm:px-12 sm:py-11">
      <section className="ctrl-paper-first">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border pb-5">
          <div className="flex max-w-full items-center gap-4">
            <img src="/assets/newlogo.png" alt="CTRL" className="h-8 w-auto shrink-0" />
            {organization ? <p className="min-w-0 break-words border-l border-border pl-4 font-semibold leading-tight">{organization}</p> : null}
          </div>
          <p className="shrink-0 text-[0.9375rem] font-semibold">Confidential</p>
        </header>

        <div className="mt-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="break-words text-[2rem] font-semibold leading-tight tracking-[-0.02em]">{candidate.name}</h2>
            <p className="mt-1.5 text-muted-foreground">{campaign.name}, {campaign.role}</p>
            <p className="text-muted-foreground">{finishedAt ? `Finished on ${day.format(new Date(finishedAt))}. ` : ""}Report made on {day.format(new Date())}.</p>
          </div>
          {complete && compositeScore !== null ? (
            <p className="flex items-baseline gap-2.5"><span className="text-[3.5rem] font-semibold leading-none tracking-[-0.03em] tabular-nums">{Math.round(compositeScore)}</span><span className="text-muted-foreground">overall,<br />out of 100</span></p>
          ) : null}
        </div>

        {complete ? null : (
          <div className="mt-6 flex items-start gap-3 rounded-lg border-2 border-[hsl(var(--brief-callout-border))] bg-[hsl(var(--brief-callout))] px-4 py-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            <div><p className="font-semibold">This report isn&apos;t complete</p><p>{marked.length} of {results.length} assessments are marked. The overall score needs all of them.</p></div>
          </div>
        )}

        {withDecision ? (
          <dl className="mt-7 grid gap-x-8 gap-y-4 ctrl-paper-two border-y border-border py-5">
            <div><dt className="text-[0.9375rem] text-muted-foreground">Hiring decision</dt><dd className="text-[1.125rem] font-semibold">{DECISIONS[report.hmDecision ?? "pending"]}</dd></div>
            {outcome ? <div><dt className="text-[0.9375rem] text-muted-foreground">Interview result</dt><dd className="text-[1.125rem] font-semibold">{outcome}</dd></div> : null}
          </dl>
        ) : null}

        {parts && compositeScore !== null ? (
          <div className="mt-9">
            <h3 className="mb-4 text-[1.125rem] font-semibold">How the {amount(compositeScore)} is made up</h3>
            <BriefParts label="What each assessment adds, out of what it's worth" parts={parts} />
          </div>
        ) : null}

        <div className="mt-9">
          <h3 className="mb-1 text-[1.125rem] font-semibold">Results</h3>
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">Score and pass mark for each assessment</caption>
            <thead className="text-[0.875rem] text-muted-foreground"><tr className="border-b border-border"><th scope="col" className="py-2 pr-4 font-medium">Assessment</th><th scope="col" className="py-2 pr-4 font-medium">Against the pass mark</th><th scope="col" className="py-2 text-right font-medium">Score</th></tr></thead>
            <tbody>
              {results.map((result) => {
                const below = isMarked(result) && result.passed === false;
                const { errors, word } = errorsIn(result);
                return (
                  <tr key={resultId(result)} className="border-b border-border align-top">
                    <th scope="row" className="py-3.5 pr-4 font-normal">
                      <span className="flex items-center gap-2 font-semibold"><AssessmentMark name={resultName(result)} />{resultName(result)}</span>
                      <span className="block text-[0.9375rem] text-muted-foreground">{headline(result)}</span>
                    </th>
                    <td className="py-3.5 pr-4 text-[0.9375rem]">
                      {isMarked(result) ? <BriefFlag tone={below ? "bad" : "ok"}>{againstPassMark(result) ?? "No pass mark"}</BriefFlag> : "–"}
                      {errors.length ? <BriefFlag tone={errors.every(({ minor }) => minor) ? "warn" : "bad"}>{countErrors({ errors, word })}</BriefFlag> : null}
                    </td>
                    <td className={cn("py-3.5 text-right text-[1.375rem] font-semibold leading-7 tabular-nums", below && "text-destructive")}>{isMarked(result) ? Math.round(result.numericScore!) : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-6 text-[0.9375rem] text-muted-foreground">Scores aren&apos;t a recommendation to hire. Only compare candidates who took the same assessments with the same weights.</p>
      </section>

      {marked.map((result) => <AssessmentSection key={resultId(result)} result={result} />)}
    </article>
  );
}

/** One assessment: what went well, what to ask about and the scores behind it. */
function AssessmentSection({ result }: { result: ReportResult }) {
  const name = resultName(result);
  const mark = finite(result.metrics?.configuredThreshold);
  const below = result.passed === false;
  const { errors, word } = errorsIn(result);
  // The errors have a list of their own.
  const points = pointsFrom(result.metrics?.insights).filter(({ id }) => !(errors.length && id.startsWith("flag-")));
  const groups = [
    { title: "Strengths", points: points.filter(({ tone }) => tone === "good") },
    { title: "Areas to explore", points: [...points.filter(({ tone }) => tone === "bad"), ...points.filter(({ tone }) => tone === "weaker")] },
  ].filter((group) => group.points.length);
  const scores = asCompetencies(result.metrics?.competencyScores).filter(({ label, score }) => typeof label === "string" && finite(score) !== null);
  const figures = (getAssessmentUiPlugin(result.assessment)?.headlineMetrics ?? []).flatMap(({ key, label, suffix, maximumKey }) => {
    const value = finite(result.metrics?.[key]);
    const maximum = maximumKey ? finite(result.metrics?.[maximumKey]) : null;
    return value === null ? [] : [{ key, label, value: `${amount(value)}${maximum === null ? suffix ?? "" : ` of ${amount(maximum)}`}` }];
  });
  return (
    <section aria-label={name} className="ctrl-paper-part mt-12 border-t-2 border-foreground pt-6">
      <div className="ctrl-paper-keep">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2.5 text-[1.375rem] font-semibold leading-tight tracking-[-0.01em]"><AssessmentMark name={name} className="h-3.5 w-3.5 rounded" />{name}</h3>
            <p className={cn("mt-1 text-[0.9375rem]", below ? "font-semibold text-destructive" : "text-muted-foreground")}>{againstPassMark(result)}{mark !== null && result.passed === result.numericScore! >= mark ? ` of ${amount(mark)}` : ""}</p>
          </div>
          <p className={cn("text-[2.25rem] font-semibold leading-none tracking-[-0.02em] tabular-nums", below && "text-destructive")}>{Math.round(result.numericScore!)}</p>
        </div>
        <BriefBar className="mt-4" value={result.numericScore!} below={below} label={`${amount(result.numericScore!)} out of 100`} />
        {figures.length ? (
          <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
            {figures.map(({ key, label, value }) => <div key={key}><dt className="text-[0.875rem] text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
        ) : null}
      </div>

      {errors.length ? (
        <div className="mt-7">
          <h4 className="ctrl-paper-title mb-3 text-[1.0625rem] font-semibold">{word[1][0]!.toUpperCase() + word[1].slice(1)}</h4>
          <PointList points={errors.map(({ id, label, detail, question, minor }) => ({ id, tone: minor ? "weaker" as const : "bad" as const, label: word[0][0]!.toUpperCase() + word[0].slice(1), title: label, evidence: detail ?? "", question: question ?? undefined }))} />
        </div>
      ) : null}

      {groups.length ? (
        <div className={cn("mt-7 grid gap-x-10 gap-y-7", groups.length > 1 && "ctrl-paper-two")}>
          {groups.map((group) => (
            <div key={group.title}>
              <h4 className="ctrl-paper-title mb-3 text-[1.0625rem] font-semibold">{group.title}</h4>
              <PointList points={group.points} />
            </div>
          ))}
        </div>
      ) : null}

      {scores.length ? (
        <div className="mt-7">
          <h4 className="ctrl-paper-title mb-2 text-[1.0625rem] font-semibold">What the score is based on</h4>
          <ul>
            {scores.map(({ id, label, score }) => (
              <li key={id} className="ctrl-paper-keep ctrl-paper-measure grid items-center gap-4 border-b border-border py-2.5 last:border-b-0">
                <span className="break-words">{label}</span>
                <BriefBar value={score} />
                <span className="text-right font-semibold tabular-nums">{Math.round(score)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
