"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { HiringManagerPortalClientService, type HiringManagerCandidateReport as Report } from "@/services/hiring-manager-portal-client.service";
import { CandidateResultsView } from "./candidate-results-view";
import { SharedCandidateNotesPanel } from "./shared-candidate-notes-panel";
import { usePortalBreadcrumbDetail } from "./portal/portal-shell";
import { reportIsPending } from "@/lib/hiring-manager/report-presentation";
import { currentInterview, INTERVIEW_STAGES, interviewWhen, stageOf } from "@/lib/interviews/progress";
import { CandidateInterviews } from "./interviews/candidate-interviews";
import { HiringDecision } from "./interviews/hiring-decision";
import { PortalAlert } from "./portal/portal-ui";
import { AssessmentAbandonedActions } from "@/components/dashboard/assessment-abandoned-actions";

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
        label: "Back to campaign",
      };
    }
    if (fromParam === "session" && sessionIdParam) {
      return {
        href: `/hiring-manager-dashboard/sessions/${encodeURIComponent(sessionIdParam)}`,
        label: "Back to session",
      };
    }
    if (campaignIdParam) {
      return {
        href: `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignIdParam)}`,
        label: "Back to campaign",
      };
    }
    if (sessionIdParam) {
      return {
        href: `/hiring-manager-dashboard/sessions/${encodeURIComponent(sessionIdParam)}`,
        label: "Back to session",
      };
    }
    return {
      href: "/hiring-manager-dashboard/candidates",
      label: "Back to candidates",
    };
  }, [fromParam, campaignIdParam, sessionIdParam, returnUrlParam]);

  const handleBack = (e: React.MouseEvent) => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      e.preventDefault();
      router.back();
    }
  };


  const assignmentId = candidateSessionId ?? candidateId;
  usePortalBreadcrumbDetail(embedded ? null : report?.candidate.name);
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
  return <div className="space-y-5">
    {!embedded && <Button variant="outline" className="min-h-11" asChild><Link href={backDestination.href} onClick={handleBack}><ArrowLeft className="mr-2 h-4 w-4" />{backDestination.label}</Link></Button>}
    {loading && <p role="status" className="rounded-lg border border-border p-6 text-sm">Loading candidate report…</p>}
    {error && <div role="alert" className="space-y-2 rounded-lg border border-destructive p-4 text-sm"><p>{error}</p><Button variant="outline" onClick={refresh}>Retry</Button></div>}
    {report && interview && stage && !interview.decidedAt && <PortalAlert tone={stage === "needs_time" || stage === "no_show" ? "warning" : "info"}>
      {INTERVIEW_STAGES[stage]}{interview.startsAt && stage === "booked" ? ` for ${interviewWhen(interview.startsAt)}` : ""}. <a href="#interview" className="underline underline-offset-4">Go to the interview</a>
    </PortalAlert>}
    {report && <CandidateResultsView report={report} onRefresh={refresh} actions={<div className="space-y-5">
      {report.interviews && <CandidateInterviews assignmentId={report.sessionId} candidateName={report.candidate.name} interviews={report.interviews} onChange={refresh} />}
      <HiringDecision report={report} complete={complete} onChange={refresh} onDecided={hmDecision => setReport(value => value ? {...value, hmDecision} : value)} />
    </div>} />}
    {report?.results.filter((result) => result.assessmentStatus === "abandoned").map((result) =>
      <AssessmentAbandonedActions
        key={result.campaignAssessmentId ?? result.id}
        candidateSessionDocumentId={report.sessionId}
        assessmentSlug={result.assessment}
        assessmentLabel={result.title ?? result.assessment}
        candidateName={report.candidate.name}
        candidateEmail={report.candidate.email}
        campaignName={report.campaign.name}
        snapshot={null}
        contentVersion={typeof result.metrics?.releaseVersion === "string" ? result.metrics.releaseVersion : null}
        onRecovered={refresh}
      />
    )}
    {report?.sharedCandidateDocumentId && <SharedCandidateNotesPanel sharedCandidateDocumentId={report.sharedCandidateDocumentId} portal="hiring_manager" />}
  </div>;
}
