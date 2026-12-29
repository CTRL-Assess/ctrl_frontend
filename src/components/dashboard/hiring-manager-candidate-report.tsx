"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { HiringManagerPortalClientService, type HiringManagerCandidateReport as Report } from "@/services/hiring-manager-portal-client.service";
import { CandidateResultsView } from "./candidate-results-view";
import { SharedCandidateNotesPanel } from "./shared-candidate-notes-panel";
import { BriefPanel, useInBriefShell } from "./brief/brief-panel";
import { BriefLoading } from "./brief/brief-ui";
import { ReportAssessments } from "./brief/report-assessments";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { buildCandidateRows, buildCandidateScores, candidateReportHref, describeScores } from "@/lib/hiring-manager/candidate-rows";
import { reportIsPending } from "@/lib/hiring-manager/report-presentation";
import { currentInterview, INTERVIEW_STAGES, interviewWhen, stageOf } from "@/lib/interviews/progress";
import { CandidateInterviews } from "./interviews/candidate-interviews";
import { HiringDecision } from "./interviews/hiring-decision";
import { PortalAlert } from "./portal/portal-ui";
import { AssessmentAbandonedActions } from "@/components/dashboard/assessment-abandoned-actions";

const finishedOn = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });

/** The others waiting for a decision on the same campaign, in the order they finished. */
function WaitingList({ sessionId, campaignId }: { sessionId: string; campaignId: string }) {
  const { campaignDetails } = useHiringManagerPortal();
  const waiting = useMemo(
    () => buildCandidateRows((campaignDetails ?? []).filter(({ id, documentId }) => id === campaignId || documentId === campaignId))
      .filter(({ stage }) => stage === "decide")
      .sort((a, b) => (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~")),
    [campaignDetails, campaignId],
  );
  const at = waiting.findIndex(({ id }) => id === sessionId);
  if (at === -1 || waiting.length < 2) return null;
  const step = (to: number, label: string, Icon: typeof ChevronLeft) => {
    const candidate = waiting[to];
    const style = "flex h-11 w-9 items-center justify-center rounded-md";
    return candidate
      ? <Link className={`${style} hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`} href={candidateReportHref(candidate)} aria-label={`${label}, ${candidate.name}`}><Icon className="h-5 w-5" aria-hidden="true" /></Link>
      : <span className={`${style} opacity-40`}><Icon className="h-5 w-5" aria-hidden="true" /></span>;
  };
  return (
    <nav aria-label="Waiting for your decision" className="-mr-2 flex items-center whitespace-nowrap text-muted-foreground">
      {step(at - 1, "Previous", ChevronLeft)}
      <span className="px-1 font-medium tabular-nums">{at + 1} of {waiting.length}</span>
      {step(at + 1, "Next", ChevronRight)}
    </nav>
  );
}

type CandidateReportProps = {candidateId: string; candidateSessionId?: string; embedded?: boolean};
export function HiringManagerCandidateReport({candidateId, candidateSessionId, embedded = false}: CandidateReportProps) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const current = useRef<Report | null>(null);
  const reload = useRef<() => void>(() => {});
  const router = useRouter();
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
        href: `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignIdParam)}`,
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
        href: `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignIdParam)}`,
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

  const handleBack = (e: React.MouseEvent) => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      e.preventDefault();
      router.back();
    }
  };


  const assignmentId = candidateSessionId ?? candidateId;
  const refresh = useCallback(() => reload.current(), []);
  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    current.current = null; setReport(null); setLoading(true); setError(null);
    async function load() {
      if (inFlight || disposed) return;
      inFlight = true;
      try {
        const data = await HiringManagerPortalClientService.getCandidateReport(assignmentId);
        if (!disposed) { current.current = data; setReport(data); setError(null); }
      } catch (err) { if (!disposed) setError(err instanceof Error ? err.message : "We couldn't load the candidate's report."); }
      finally { inFlight = false; if (!disposed) setLoading(false); }
    }
    reload.current = () => void load();
    void load();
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
  const inShell = useInBriefShell();
  const back = embedded ? undefined : { ...backDestination, onClick: handleBack };
  const print = () => window.print();

  if (!report) {
    return <>
      <BriefPanel title="Candidate report" back={back} />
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
    <BriefPanel
      title={candidate.name}
      back={back}
      aside={inShell && !embedded ? <WaitingList sessionId={report.sessionId} campaignId={campaign.documentId} /> : null}
      lead={<>{describeScores(scores)} <span className="block">{campaign.name}, {campaign.role}.</span></>}
      decision={<HiringDecision report={report} complete={complete} onChange={refresh} onDecided={hmDecision => setReport(value => value ? {...value, hmDecision} : value)} />}
    >
      <p className="flex items-baseline gap-3">
        {complete && compositeScore !== null
          ? <><span className="text-[4rem] font-semibold leading-none tracking-[-0.03em] tabular-nums">{Math.round(compositeScore)}</span><span className="text-muted-foreground">overall, out of 100</span></>
          : <span className="text-muted-foreground">The overall score shows when every assessment is marked.</span>}
      </p>
    </BriefPanel>

    <div className="space-y-5 print:hidden">
      {error ? <PortalAlert tone="error"><p>{error}</p></PortalAlert> : null}
      {interview && stage && !interview.decidedAt ? <PortalAlert tone={stage === "needs_time" || stage === "no_show" ? "warning" : "info"}>
        {INTERVIEW_STAGES[stage]}{interview.startsAt && stage === "booked" ? ` for ${interviewWhen(interview.startsAt)}` : ""}. <a href="#interview" className="underline underline-offset-4">Go to the interview</a>
      </PortalAlert> : null}
      <ReportAssessments key={report.sessionId} report={report} onRefresh={refresh} />
      {report.interviews ? <CandidateInterviews assignmentId={report.sessionId} candidateName={candidate.name} interviews={report.interviews} onChange={refresh} /> : null}
      {results.filter((result) => result.assessmentStatus === "abandoned").map((result) =>
        <AssessmentAbandonedActions
          key={result.campaignAssessmentId ?? result.id}
          candidateSessionDocumentId={report.sessionId}
          assessmentSlug={result.assessment}
          assessmentLabel={result.title ?? result.assessment}
          candidateName={candidate.name}
          candidateEmail={candidate.email}
          campaignName={campaign.name}
          snapshot={null}
          contentVersion={typeof result.metrics?.releaseVersion === "string" ? result.metrics.releaseVersion : null}
          onRecovered={refresh}
        />
      )}
      {report.sharedCandidateDocumentId ? <SharedCandidateNotesPanel sharedCandidateDocumentId={report.sharedCandidateDocumentId} portal="hiring_manager" /> : null}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[38rem] text-muted-foreground">
          {finishedAt ? `Finished ${finishedOn.format(new Date(finishedAt))}. ` : ""}Scores aren&apos;t a recommendation to hire. Only compare candidates who took the same assessments with the same weights.
        </p>
        <Button variant="outline" className="min-h-12 px-6" onClick={print}>Print report</Button>
      </div>
    </div>
    <div className="hidden print:block"><CandidateResultsView report={report} onRefresh={refresh} printOnly /></div>
  </>;
}
