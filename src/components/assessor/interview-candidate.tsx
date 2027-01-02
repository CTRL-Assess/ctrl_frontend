"use client";

import { useCallback, useEffect, useState } from "react";
import { AssessmentPopup, useAssessmentPopup } from "@/components/dashboard/brief/assessment-popup";
import { BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { ReportAssessments } from "@/components/dashboard/brief/report-assessments";
import { AreasTray, ErrorsTray } from "@/components/dashboard/brief/report-tray";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AssignmentAssessmentReport } from "@/lib/hiring-manager/assignment-assessment-report";
import { isMarked } from "@/lib/hiring-manager/report-facts";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { isOpen } from "@/lib/interviews/form";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import type { InterviewRoom } from "@/lib/interviews/room";
import type { InterviewMethod, InterviewRoomRecord } from "@/types/interview.types";
import { InterviewPlan } from "./interview-plan-details";
import { useNow } from "./use-now";

/** The assessment report the hiring manager sent them to interview on. */
function CandidateReport({ record }: { record: InterviewRoomRecord }) {
  const [report, setReport] = useState<AssignmentAssessmentReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const popup = useAssessmentPopup();
  const path = `/assessor/interviews/${record.id}/report`;

  const load = useCallback(async () => {
    setError(null);
    try {
      setReport(await interviewRequest<AssignmentAssessmentReport>(path));
    } catch (problem) {
      setError(messageFrom(problem));
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div role="alert" className="space-y-2 text-[0.9375rem]">
        <p>{error}</p>
        <Button type="button" variant="outline" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!report) return <BriefLoading label="Loading their report…" rows={4} />;
  const whole = {
    ...report,
    sessionId: record.id,
    candidate: { documentId: null, name: record.candidateName },
    campaign: {
      documentId: record.campaign.id,
      name: record.campaign.title,
      role: record.role,
      resolvedStackSummary: report.resolvedStackSummary,
      assessmentStack: report.assessmentStack,
    },
    assessmentSession: null,
    hmDecision: null,
  };
  const { results, compositeScore } = whole;
  const complete = results.length > 0 && results.every(isMarked);
  return (
    <section aria-label="Assessment report" className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-border pt-6">
        <h2 className="text-[1.0625rem] font-semibold leading-snug">Assessment report</h2>
        <p className="flex items-baseline gap-2">
          {complete && compositeScore !== null
            ? <><span className="text-[2.5rem] font-semibold leading-none tracking-[-0.02em] tabular-nums">{Math.round(compositeScore)}</span><span className="text-muted-foreground">overall, out of 100</span></>
            : <span className="text-[0.9375rem] text-muted-foreground">There&apos;s an overall score when everything is marked.</span>}
        </p>
      </div>
      <ErrorsTray results={results} onOpen={popup.show} />
      <ReportAssessments report={whole} onOpen={popup.show} />
      <AreasTray results={results} onOpen={popup.show} />
      <AssessmentPopup
        popup={popup}
        report={whole}
        onRefresh={() => void load()}
        evidenceUrl={(_id, result) => `/api${path}/assessments/${encodeURIComponent(result.campaignAssessmentId ?? "")}/evidence`}
      />
    </section>
  );
}

/** Marks someone as not having turned up, once the interview should have started. */
function NoShow({ room, busy }: { room: InterviewRoom; busy: boolean }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <Button type="button" size="sm" variant="ghost" className="h-10 sm:h-9" onClick={() => setSure(true)}>They didn&apos;t turn up</Button>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[0.9375rem]">
      <p>Tell the hiring manager they didn&apos;t turn up?</p>
      <Button type="button" size="sm" className="h-10 sm:h-9" disabled={busy} onClick={() => void room.act("/no-show", { method: "PUT", body: { noShow: true } })}>Yes, mark it</Button>
      <Button type="button" size="sm" variant="ghost" className="h-10 sm:h-9" onClick={() => setSure(false)}>Cancel</Button>
    </div>
  );
}

/** How to hold the interview, what they need, and how they did before it. */
export function InterviewCandidate({ record, room, busy }: { record: InterviewRoomRecord; room: InterviewRoom; busy: boolean }) {
  const before = record.status === "booked" && isOpen(record);
  const now = useNow();
  const started = record.startsAt !== null && new Date(record.startsAt).getTime() <= now;
  return (
    <section aria-label="Candidate" className="flex min-h-0 min-w-0 flex-1 flex-col bg-[hsl(var(--brief-side))]">
      <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2 sm:px-6">
        <label htmlFor="interview-method" className="text-[0.9375rem] font-semibold">Interview by</label>
        <Select value={record.method} disabled={!before || busy} onValueChange={(method) => void room.act("/method", { method: "PUT", body: { method } })}>
          <SelectTrigger id="interview-method" className="h-10 w-44 sm:h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(Object.keys(INTERVIEW_METHODS) as InterviewMethod[]).map((method) => <SelectItem key={method} value={method}>{INTERVIEW_METHODS[method].label}</SelectItem>)}
          </SelectContent>
        </Select>
        {before && started ? <div className="sm:ml-auto"><NoShow room={room} busy={busy} /></div> : null}
      </div>
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
        <InterviewPlan interviewId={record.id} method={record.method} details={record.details} locked={!before} onLink={room.askNow} />
        <CandidateReport record={record} />
        <p className="text-[0.9375rem] text-muted-foreground">The interview is scored separately and doesn&apos;t change these results.</p>
      </div>
    </section>
  );
}
