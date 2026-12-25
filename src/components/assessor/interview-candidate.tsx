"use client";

import { useCallback, useEffect, useState } from "react";
import { CandidateResultsView } from "@/components/dashboard/candidate-results-view";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AssignmentAssessmentReport } from "@/lib/hiring-manager/assignment-assessment-report";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { isOpen } from "@/lib/interviews/form";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import type { InterviewRoom } from "@/lib/interviews/room";
import type { HiringManagerAssessmentResult } from "@/types/hiring-manager.types";
import type { InterviewMethod, InterviewRoomRecord } from "@/types/interview.types";
import { InterviewPlan } from "./interview-plan-details";
import { useNow } from "./use-now";

/** The assessment report the hiring manager sent them to interview on. */
function CandidateReport({ record }: { record: InterviewRoomRecord }) {
  const [report, setReport] = useState<AssignmentAssessmentReport | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      <div role="alert" className="space-y-2 text-sm">
        <p>{error}</p>
        <Button type="button" variant="outline" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!report) return <p role="status" className="text-sm text-muted-foreground">Loading their report…</p>;
  return (
    <CandidateResultsView
      viewer="Assessor view"
      onRefresh={() => void load()}
      evidenceUrl={(_id: string, result: HiringManagerAssessmentResult) =>
        `/api${path}/assessments/${encodeURIComponent(result.campaignAssessmentId ?? "")}/evidence`
      }
      report={{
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
      }}
    />
  );
}

/** Marks someone as not having turned up, once the interview should have started. */
function NoShow({ room, busy }: { room: InterviewRoom; busy: boolean }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <Button type="button" size="sm" variant="ghost" className="h-10 sm:h-9" onClick={() => setSure(true)}>They didn&apos;t turn up</Button>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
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
    <section aria-label="Candidate" className="flex min-h-0 min-w-0 flex-1 flex-col bg-muted/25">
      <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-card px-4 py-2">
        <label htmlFor="interview-method" className="text-sm font-medium">Interview by</label>
        <Select value={record.method} disabled={!before || busy} onValueChange={(method) => void room.act("/method", { method: "PUT", body: { method } })}>
          <SelectTrigger id="interview-method" className="h-10 w-44 sm:h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(Object.keys(INTERVIEW_METHODS) as InterviewMethod[]).map((method) => <SelectItem key={method} value={method}>{INTERVIEW_METHODS[method].label}</SelectItem>)}
          </SelectContent>
        </Select>
        {before && started ? <div className="sm:ml-auto"><NoShow room={room} busy={busy} /></div> : null}
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
        <InterviewPlan interviewId={record.id} method={record.method} details={record.details} locked={!before} onLink={room.askNow} />
        <CandidateReport record={record} />
        <p className="text-xs text-muted-foreground">The interview is scored separately and doesn&apos;t change these results.</p>
      </div>
    </section>
  );
}
