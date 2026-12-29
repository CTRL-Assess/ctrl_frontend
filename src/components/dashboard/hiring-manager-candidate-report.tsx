"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { HiringManagerPortalClientService, type HiringManagerCandidateReport as Report } from "@/services/hiring-manager-portal-client.service";
import { CandidateResultsView } from "./candidate-results-view";
import { NotesTray } from "./brief/candidate-notes";
import { headerMainClass, headerQuietClass, PageHeader, useInPortal } from "./brief/page-header";
import { BriefCard, BriefLoading } from "./brief/brief-ui";
import { AssessmentPopup, useAssessmentPopup } from "./brief/assessment-popup";
import { ReportAssessments } from "./brief/report-assessments";
import { AreasTray, ErrorsTray } from "./brief/report-tray";
import { useCameFrom } from "@/hooks/use-came-from";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { useFirstDraw } from "@/hooks/use-first-draw";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { buildCandidateRows, buildCandidateScores, candidateReportHref, describeScores, fullReportHref } from "@/lib/hiring-manager/candidate-rows";
import { assessmentName } from "@/lib/hiring-manager/assessment-matching";
import { reportIsPending } from "@/lib/hiring-manager/report-presentation";
import { currentInterview, INTERVIEW_STAGES, interviewWhen, stageOf } from "@/lib/interviews/progress";
import { CandidateInterviews } from "./interviews/candidate-interviews";
import { HiringDecision } from "./interviews/hiring-decision";
import { PortalAlert } from "./portal/portal-ui";
import { AssessmentAbandonedActions } from "@/components/dashboard/assessment-abandoned-actions";

const finishedOn = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });

/** Gets the next person ready once this page has settled, because that's where most people go. */
function usePreloadedReport(id: string | undefined) {
  useEffect(() => {
    if (!id) return;
    const timer = window.setTimeout(() => HiringManagerPortalClientService.preloadCandidateReport(id), 1_000);
    return () => window.clearTimeout(timer);
  }, [id]);
}

/** The others waiting for a decision on the same campaign, in the order they finished. */
function WaitingList({ sessionId, campaignId, hmDecision }: { sessionId: string; campaignId: string; hmDecision: Report["hmDecision"] }) {
  const { campaignDetails, loadOverview } = useHiringManagerPortal();
  // Deciding changes who is waiting, here and in the left column.
  useEffect(() => void loadOverview(), [hmDecision, loadOverview]);
  const waiting = useMemo(
    () => buildCandidateRows((campaignDetails ?? []).filter(({ id, documentId }) => id === campaignId || documentId === campaignId))
      .filter(({ stage }) => stage === "decide")
      .sort((a, b) => (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~")),
    [campaignDetails, campaignId],
  );
  const at = waiting.findIndex(({ id }) => id === sessionId);
  usePreloadedReport(at === -1 ? undefined : waiting[at + 1]?.id);
  if (at === -1 || waiting.length < 2) return null;
  const step = (to: number, label: string, Icon: typeof ChevronLeft) => {
    const candidate = waiting[to];
    const style = "flex h-11 w-9 items-center justify-center rounded-md";
    return candidate
      ? <Link className={`${style} hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`} href={candidateReportHref(candidate)} aria-label={`${label}, ${candidate.name}`}><Icon className="h-5 w-5" aria-hidden="true" /></Link>
      : <span className={`${style} opacity-40`}><Icon className="h-5 w-5" aria-hidden="true" /></span>;
  };
  return (
    <nav aria-label="Waiting for your decision" className="-mr-2 flex items-center whitespace-nowrap text-[0.9375rem] text-muted-foreground">
      {step(at - 1, "Previous", ChevronLeft)}
      <span className="px-1 font-medium tabular-nums">{at + 1} of {waiting.length}</span>
      {step(at + 1, "Next", ChevronRight)}
    </nav>
  );
}

/** Someone else to decide on, from the same campaign if there is one. */
function NextCandidate({ sessionId, campaignId }: { sessionId: string; campaignId: string }) {
  const { campaignDetails } = useHiringManagerPortal();
  const next = useMemo(() => {
    const here = new Set(campaignDetails.filter(({ id, documentId }) => id === campaignId || documentId === campaignId).map(({ id }) => id));
    return buildCandidateRows(campaignDetails)
      .filter(({ id, stage }) => stage === "decide" && id !== sessionId)
      .sort((a, b) => Number(here.has(b.campaignId)) - Number(here.has(a.campaignId)) || (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~"))[0];
  }, [campaignDetails, campaignId, sessionId]);
  usePreloadedReport(next?.id);
  return next
    ? <Link className={`${headerMainClass} min-h-11 w-full`} href={candidateReportHref(next)}>Next, {next.name}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
    : <Link className={`${headerQuietClass} min-h-11 w-full`} href="/hiring-manager-dashboard/candidates?stage=everyone">Nobody else is waiting. See everyone</Link>;
}

type CandidateReportProps = {candidateId: string; candidateSessionId?: string; embedded?: boolean};
export function HiringManagerCandidateReport({candidateId, candidateSessionId, embedded = false}: CandidateReportProps) {
  const assignmentId = candidateSessionId ?? candidateId;
  const firstDraw = useFirstDraw();
  const [report, setReport] = useState<Report | null>(() => (firstDraw ? null : HiringManagerPortalClientService.peekCandidateReport(assignmentId)?.report ?? null));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const current = useRef<Report | null>(null);
  const reload = useRef<(quiet?: boolean) => Promise<boolean>>(async () => false);
  const popup = useAssessmentPopup();
  const searchParams = useSearchParams();
  const fromParam = searchParams.get("from");
  const campaignIdParam = searchParams.get("campaignId");
  const sessionIdParam = searchParams.get("sessionId");
  const returnUrlParam = searchParams.get("returnUrl");
  const backDestination = useMemo(() => {
    if (returnUrlParam) {
      return { href: returnUrlParam, label: "Back" };
    }
    if (fromParam === "campaign" && campaignIdParam) {
      return {
        href: `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignIdParam)}?tab=candidates`,
        label: "Campaign",
      };
    }
    if (campaignIdParam && sessionIdParam) {
      return {
        href: `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignIdParam)}/sessions/${encodeURIComponent(sessionIdParam)}`,
        label: "Session",
      };
    }
    if (fromParam === "session" && sessionIdParam) {
      return {
        href: `/hiring-manager-dashboard/sessions/${encodeURIComponent(sessionIdParam)}`,
        label: "Session",
      };
    }
    if (campaignIdParam) {
      return {
        href: `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignIdParam)}?tab=candidates`,
        label: "Campaign",
      };
    }
    if (sessionIdParam) {
      return {
        href: `/hiring-manager-dashboard/sessions/${encodeURIComponent(sessionIdParam)}`,
        label: "Session",
      };
    }
    return {
      href: "/hiring-manager-dashboard/candidates",
      label: "Candidates",
    };
  }, [fromParam, campaignIdParam, sessionIdParam, returnUrlParam]);

  const cameFrom = useCameFrom(backDestination, assignmentId);

  const refresh = useCallback(() => void reload.current(), []);
  usePortalReload((quiet) => reload.current(quiet));
  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    // Show what's already here at once, then check it.
    const kept = HiringManagerPortalClientService.peekCandidateReport(assignmentId);
    let checked = Boolean(kept?.isNew);
    current.current = kept?.report ?? null; setReport(current.current); setLoading(!checked); setError(null);
    async function load(quiet = false) {
      if (inFlight || disposed) return true;
      inFlight = true;
      try {
        const data = await HiringManagerPortalClientService.getCandidateReport(assignmentId);
        if (!disposed) { current.current = data; setReport(data); setError(null); checked = true; }
        return true;
      } catch (err) {
        if (disposed) return false;
        // Never leave someone deciding on results that couldn't be checked.
        if (!checked) { current.current = null; setReport(null); }
        if (!quiet || !checked) setError(err instanceof Error ? err.message : "We couldn't load the candidate's report.");
        return false;
      }
      finally { inFlight = false; if (!disposed) setLoading(false); }
    }
    reload.current = load;
    if (!checked) void load();
    const poll = () => { if (document.visibilityState === "visible" && (!current.current || reportIsPending(current.current.results))) void load(); };
    const interval = window.setInterval(poll, 15000);
    // The candidate or an assessor may have changed the interview meanwhile.
    const onReturn = () => { if (document.visibilityState === "visible" && current.current?.interviews?.length) void load(); else poll(); };
    document.addEventListener("visibilitychange", onReturn);
    return () => { disposed = true; clearInterval(interval); document.removeEventListener("visibilitychange", onReturn); };
  }, [assignmentId]);
  const complete = Boolean(report && report.results.length > 0 && report.results.every(result => result.assessmentStatus === "completed" && result.numericScore !== null));
  const { current: interview } = currentInterview(report?.interviews ?? []);
  const stage = interview && stageOf(interview);
  const inShell = useInPortal();
  const back = embedded ? undefined : cameFrom;

  if (!report) {
    return <>
      <PageHeader title="Candidate report" back={back} />
      {loading ? <BriefLoading label="Loading candidate report…" rows={4} /> : null}
      {error ? <PortalAlert tone="error"><div role="alert"><p>{error}</p><Button variant="outline" className="mt-3" onClick={refresh}>Try again</Button></div></PortalAlert> : null}
    </>;
  }

  const { campaign, candidate, results, compositeScore } = report;
  const scores = buildCandidateScores(
    { ...campaign, assessmentStack: campaign.assessmentStack.length ? campaign.assessmentStack : results.map(({ assessment }) => assessment) },
    results,
  );
  const finishedAt = results.map((result) => result.completedAt).filter((at): at is string => Boolean(at)).sort().at(-1);
  return <>
    <PageHeader
      title={candidate.name}
      back={back}
      aside={inShell && !embedded ? <WaitingList sessionId={report.sessionId} campaignId={campaign.documentId} hmDecision={report.hmDecision} /> : null}
      lead={<>{describeScores(scores)} <span className="block">{campaign.name}, {campaign.role}.</span></>}
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <p className="flex max-w-[18rem] items-baseline gap-2">
        {complete && compositeScore !== null
          ? <><span className="text-[2.5rem] font-semibold leading-none tracking-[-0.02em] tabular-nums">{Math.round(compositeScore)}</span><span className="text-muted-foreground">overall, out of 100</span></>
          : <span className="text-muted-foreground">You&apos;ll see an overall score when everything is marked.</span>}
      </p>
      {embedded ? null : <Link className={headerQuietClass} href={fullReportHref(report.sessionId, campaign.documentId)}><FileText className="h-4 w-4" aria-hidden="true" />View full report</Link>}
      </div>
    </PageHeader>

    <div className="ctrl-split print:hidden"><div className="ctrl-split-grid">
    <div className="space-y-7">
      {error ? <PortalAlert tone="error"><p>{error}</p></PortalAlert> : null}
      {interview && stage && !interview.decidedAt ? <PortalAlert tone={stage === "needs_time" || stage === "no_show" ? "warning" : "info"}>
        {INTERVIEW_STAGES[stage]}{interview.startsAt && stage === "booked" ? ` for ${interviewWhen(interview.startsAt)}` : ""}. <a href="#interview" className="underline underline-offset-4">Go to the interview</a>
      </PortalAlert> : null}
      <ReportAssessments key={report.sessionId} report={report} onOpen={popup.show} />
      {report.interviews ? <CandidateInterviews assignmentId={report.sessionId} candidateName={candidate.name} interviews={report.interviews} onChange={refresh} /> : null}
      {results.filter((result) => result.assessmentStatus === "abandoned").map((result) =>
        <AssessmentAbandonedActions
          key={result.campaignAssessmentId ?? result.id}
          candidateSessionDocumentId={report.sessionId}
          assessmentSlug={result.assessment}
          assessmentLabel={assessmentName(result.title ?? result.assessment)}
          candidateName={candidate.name}
          candidateEmail={candidate.email}
          campaignName={campaign.name}
          snapshot={null}
          contentVersion={typeof result.metrics?.releaseVersion === "string" ? result.metrics.releaseVersion : null}
          onRecovered={refresh}
        />
      )}
        <p className="max-w-[42rem] text-[0.9375rem] text-muted-foreground">
          {complete && finishedAt ? `Finished ${finishedOn.format(new Date(finishedAt))}. ` : ""}Scores aren&apos;t a recommendation to hire. Only compare candidates who took the same assessments with the same weights.
        </p>
      {complete && report.hmDecision !== "approved" && report.hmDecision !== "rejected" ? <a href="#decision" className={`${headerMainClass} ctrl-split-jump sticky bottom-4 min-h-11 w-full shadow-lg`}>Go to your decision</a> : null}
    </div>
    <aside aria-label="Errors and your decision" className="ctrl-split-side space-y-4">
    <ErrorsTray key={`errors-${report.sessionId}`} results={results} onOpen={popup.show} />
    <BriefCard boxed id="decision" className="scroll-mt-16">
      <HiringDecision report={report} complete={complete} onChange={refresh} onDecided={hmDecision => setReport(value => value ? {...value, hmDecision} : value)}
        next={inShell && !embedded ? <NextCandidate sessionId={report.sessionId} campaignId={campaign.documentId} /> : null} />
    </BriefCard>
    <NotesTray key={`notes-${report.sessionId}`} candidateId={report.sessionId} name={candidate.name} decision={report.hmDecision} />
    <AreasTray key={`areas-${report.sessionId}`} results={results} onOpen={popup.show} />
    </aside>
    </div></div>
    <AssessmentPopup popup={popup} report={report} onRefresh={refresh} />
    <div className="hidden print:block"><CandidateResultsView report={report} onRefresh={refresh} printOnly /></div>
  </>;
}
