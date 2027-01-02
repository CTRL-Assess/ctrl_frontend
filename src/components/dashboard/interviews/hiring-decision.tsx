"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { NoRecruitmentNotice } from "@/components/dashboard/no-recruitment-notice";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { HIRING_STEP_LABELS, hiringStepDetail } from "@/lib/hiring-steps";
import { nameOf, outcomeOf } from "@/lib/interviews/form";
import { currentInterview, hasResult, interviewWhen, latestResult, OUTCOME_LABEL } from "@/lib/interviews/progress";
import { HiringManagerPortalClientService, type HiringManagerCandidateReport as Report } from "@/services/hiring-manager-portal-client.service";
import type { ManagerInterview } from "@/types/interview.types";
import { SendToInterview } from "./send-to-interview";

type Decision = "approve" | "reject" | "reopen";

/** What deciding now does to an interview that isn't finished. */
function consequence(interview: ManagerInterview | null, name: string): string | null {
  if (interview?.status === "to_book") return "Deciding now calls off the interview.";
  if (interview?.status === "correcting") {
    return `${nameOf(interview, interview.corrections.at(-1)!.by)} is correcting the result. Deciding now keeps the original.`;
  }
  if (interview?.status !== "booked") return null;
  return new Date(interview.startsAt!) > new Date()
    ? `Deciding now calls off the interview on ${interviewWhen(interview.startsAt!)}. ${name} is told it isn't going ahead.`
    : "The assessors haven't handed in their result, and can't once you decide.";
}

function outcomeText(interview: ManagerInterview, result: NonNullable<ReturnType<typeof latestResult>>) {
  const { status } = outcomeOf({ ...interview, form: result.form, views: result.views });
  return OUTCOME_LABEL[status === "not_agreed" ? "not_agreed" : result.form.result!];
}

/** The latest result, even if they've been asked to come back since. */
function lastInterview(interviews: readonly ManagerInterview[]) {
  const { current, others } = currentInterview(interviews);
  const interview = [current, ...others].find((one) => one && hasResult(one)) ?? null;
  const result = interview && latestResult(interview);
  return result ? { interview, result, outcome: outcomeText(interview, result) } : null;
}
/** Their interview result in words, such as PASS. Null if there isn't one yet. */
export const interviewOutcome = (interviews: readonly ManagerInterview[]) => lastInterview(interviews)?.outcome ?? null;

/** What to ask when passing someone on needs a reason. */
const ASK_WHY = {
  not_interviewed: { button: "Pass without an interview", question: "Why are you passing them on without an interview?", saved: "Passed on without an interview" },
  failed: { button: "Pass anyway", question: "Their interview result was FAIL. Why are you passing them on?", saved: "Passed on after a FAIL" },
} as const;

/** Send to interview, pass on to recruitment, or reject. */
export function HiringDecision({
  report,
  complete,
  onDecided,
  onChange,
  next,
}: {
  report: Report;
  /** Every assessment is finished and scored. */
  complete: boolean;
  onDecided: (hmDecision: "approved" | "rejected" | "pending") => void;
  /** Where to go once they've decided. */
  next?: ReactNode;
  /** Loads the page again. */
  onChange: () => void;
}) {
  const [asking, setAsking] = useState<"interview" | "reason" | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState<Decision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  useHoldPortalRefresh(asking !== null || submitting !== null);

  const { name } = report.candidate;
  const { hmDecision, hiring, interviews } = report;
  const { current, others } = currentInterview(interviews ?? []);
  const last = lastInterview(interviews ?? []);
  const result = last?.result ?? null;
  const interviewed = result !== null;
  const outcome = last?.outcome ?? null;
  const decided = hmDecision === "approved" || hmDecision === "rejected";
  const canDecide = complete && !decided;
  const waiting = current?.status === "to_book" || current?.status === "booked";
  const canSend = canDecide && Boolean(interviews) && !waiting && current?.status !== "correcting";
  const needsReason = !interviews ? null : !result ? "not_interviewed" : result.form.result === "fail" ? "failed" : null;
  // Once recruitment has started, only they can move the candidate.
  const pickedUp = hmDecision === "approved" && hiring && hiring.step !== "passed_on" ? hiring : null;
  const warning = canDecide ? consequence(current, name) : null;

  const decide = async (decision: Decision, note?: string) => {
    setSubmitting(decision);
    setError(null);
    try {
      const saved = await HiringManagerPortalClientService.submitCandidateDecision({
        candidateSessionId: report.sessionId,
        decision,
        note,
      });
      setAsking(null);
      setReason("");
      onDecided(saved.hmDecision);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't save your decision.");
    } finally {
      setSubmitting(null);
      onChange();
    }
  };

  const wide = "min-h-11 w-full whitespace-normal";
  const sendButton = (main: boolean) => (
    <Button variant={main ? "default" : "outline"} className={wide} disabled={submitting !== null} onClick={() => setAsking("interview")}>
      {current ? "Ask for another interview" : "Send to interview"}
    </Button>
  );

  return (
    <section aria-label="Hiring decision" className="space-y-4">
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {report.hasRecruitment === false && (canDecide || hmDecision === "approved") ? <NoRecruitmentNotice /> : null}
      {outcome ? (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-3">
          <div className="rounded-lg bg-muted p-3">
            <dt className="text-muted-foreground">Assessments</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">
              {report.compositeScore === null ? "Not scored" : `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(report.compositeScore)} / 100`}
            </dd>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <dt className="text-muted-foreground">Interview</dt>
            <dd className="mt-1 text-lg font-semibold">{outcome}</dd>
          </div>
        </dl>
      ) : null}

      {canDecide && asking === "interview" && canSend ? (
        <SendToInterview
          assignmentId={report.sessionId}
          campaignId={report.campaign.documentId}
          candidateName={name}
          previous={current ?? others[0] ?? null}
          second={interviewed}
          onChange={onChange}
          onClose={() => setAsking(null)}
        />
      ) : canDecide && asking === "reason" && needsReason ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void decide("approve", reason);
          }}
        >
          <label htmlFor={`${id}-reason`} className="block font-semibold">
            {ASK_WHY[needsReason].question}
          </label>
          <Textarea
            id={`${id}-reason`}
            required
            value={reason}
            maxLength={500}
            disabled={submitting !== null}
            aria-describedby={`${id}-help`}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-[72px] text-sm leading-6"
          />
          <p id={`${id}-help`} className="text-muted-foreground">
            Only this campaign&apos;s hiring managers can see this.
            {warning ? ` ${warning}` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="min-h-11" disabled={submitting !== null || !reason.trim()}>
              {submitting === "approve" ? "Saving…" : "Pass on to recruitment"}
            </Button>
            <Button type="button" variant="ghost" className="min-h-11" disabled={submitting !== null} onClick={() => setAsking(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : canDecide ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-[1.0625rem] font-semibold leading-snug">
              {canSend && !interviewed ? "What happens next?" : `Should ${name} go on to recruitment?`}
            </h2>
            <p className="mt-2 text-muted-foreground">
              {warning ?? "Rejecting doesn't email them. You can change this until recruitment starts checks."}
            </p>
          </div>
          <div className="grid gap-3">
            {canSend && !interviewed ? sendButton(true) : null}
            {needsReason ? (
              <Button variant="outline" className={wide} disabled={submitting !== null} onClick={() => setAsking("reason")}>
                {ASK_WHY[needsReason].button}
              </Button>
            ) : (
              <Button className={wide} disabled={submitting !== null} onClick={() => void decide("approve")}>
                {submitting === "approve" ? "Saving…" : "Pass"}
              </Button>
            )}
            {canSend && interviewed ? sendButton(false) : null}
            <Button variant="outline" className={wide} disabled={submitting !== null} onClick={() => void decide("reject")}>
              {submitting === "reject" ? "Saving…" : "Reject"}
            </Button>
          </div>
        </div>
      ) : !decided ? (
        <div>
          <h2 className="text-[1.0625rem] font-semibold leading-snug">Your decision</h2>
          <p className="mt-2 text-muted-foreground">You can decide once every assessment is marked.</p>
        </div>
      ) : null}

      {decided ? (
        <div className="space-y-4">
          <p className="text-muted-foreground">
            {hmDecision === "rejected" ? (
              <><strong className="font-semibold text-foreground">Rejected.</strong> This doesn&apos;t email the candidate.{report.rejectionEmailsOn ? <> You can do that from <Link className="text-foreground underline underline-offset-4" href="/hiring-manager-dashboard/candidates?stage=rejected&outcome=not_told">Candidates</Link> when you&apos;re ready.</> : null}</>
            ) : pickedUp ? (
              <>Passed on. Recruitment: <strong className="font-semibold text-foreground">{HIRING_STEP_LABELS[pickedUp.step]}</strong> · {hiringStepDetail(pickedUp)}</>
            ) : (
              <><strong className="font-semibold text-foreground">Passed on to recruitment.</strong> You can change your mind until they start checks. The candidate hasn&apos;t been told.</>
            )}
          </p>
          {next}
          {pickedUp ? null : (
            <Button variant="outline" className={wide} disabled={submitting !== null} onClick={() => void decide("reopen")}>
              {submitting === "reopen" ? "Saving…" : "Change decision"}
            </Button>
          )}
        </div>
      ) : null}
      {decided && report.hmDecisionNote ? (
        <p className="whitespace-pre-wrap break-words text-muted-foreground">
          {hmDecision === "approved" && needsReason ? <strong className="font-semibold text-foreground">{ASK_WHY[needsReason].saved}: </strong> : null}
          {report.hmDecisionNote}
        </p>
      ) : null}
    </section>
  );
}
