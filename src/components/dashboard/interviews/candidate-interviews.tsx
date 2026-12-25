"use client";

import { useState, type ReactNode } from "react";
import { PortalAlert, portalToneBadge } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { ASSESSORS_NEEDED, conductors } from "@/lib/interviews/form";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import { currentInterview, hasResult, INTERVIEW_STAGES, interviewWhen, stageOf } from "@/lib/interviews/progress";
import { formatInterviewDay, formatTimeRange } from "@/lib/interviews/times";
import type { AssessorStatus, InterviewStatus, ManagerInterview } from "@/types/interview.types";
import { AllowOneAssessor } from "./allow-one-assessor";
import { CampaignInterviewLink } from "./campaign-interview-link";
import { ChangeAssessors } from "./change-assessors";
import { InterviewOutcome } from "./interview-outcome";
import { InterviewQuestions } from "./second-interview-questions";
import { useInterviewSettings } from "./send-to-interview";
import { useInterviewChange } from "./use-interview-change";

const PERSON_STATUS: Record<Exclude<AssessorStatus, "released">, string> = {
  asked: "Hasn't answered yet",
  conducting: "Conducting",
  not_conducting: "Not conducting",
  left: "No longer on it",
  absent: "Wasn't there",
};

const hasStarted = ({ startsAt, startedAt }: ManagerInterview) =>
  startedAt !== null || (startsAt !== null && new Date(startsAt) <= new Date());

function Plan({ interview }: { interview: ManagerInterview }) {
  const { method, details, startsAt, endsAt } = interview;
  const { label, icon: Icon } = INTERVIEW_METHODS[method];
  const rows: [string, ReactNode][] = [
    ["When", startsAt && endsAt ? `${formatInterviewDay(startsAt)}, ${formatTimeRange(startsAt, endsAt)}` : "Not booked yet"],
    ["How", <span key="how" className="inline-flex items-center gap-1.5"><Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />{label}</span>],
  ];
  if (method === "face_to_face") rows.push(["Where", details.address ?? "No address"]);
  if (method === "phone" && details.phone) rows.push(["Their number", details.phone]);
  if (method === "teams" && interview.status === "booked") rows.push(["Teams link", details.joinUrl ? "Added" : "Not added yet. One of the assessors adds it."]);
  if (details.adjustment) rows.push(["What they need", details.adjustment]);
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
      {rows.map(([term, detail]) => (
        <div key={term} className="sm:contents">
          <dt className="text-muted-foreground">{term}</dt>
          <dd className="whitespace-pre-wrap break-words font-medium">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

function People({ interview }: { interview: ManagerInterview }) {
  const shown = interview.people.filter(({ status }) => status !== "released");
  if (shown.length === 0) return null;
  return (
    <ul aria-label="Assessors on this interview" className="divide-y divide-border rounded-md border border-border">
      {shown.map(({ id, name, status, isManager }) => (
        <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-3 p-3">
          <span className="break-words font-medium">
            {name}
            {isManager ? <span className="font-normal text-muted-foreground"> · also a hiring manager on this campaign</span> : null}
          </span>
          <span className="text-muted-foreground">{PERSON_STATUS[status as keyof typeof PERSON_STATUS]}</span>
        </li>
      ))}
    </ul>
  );
}

/** What's happening, and what the hiring manager needs to do about it. */
function Situation({ interview, name, assignmentId, onChange }: { interview: ManagerInterview; name: string; assignmentId: string; onChange: () => void }) {
  const { status, changeRequest, people, alone } = interview;
  const settings = useInterviewSettings(changeRequest || status === "to_book" ? interview.campaign.id : null);
  const nothingFree = settings?.freeTimes === 0;
  const free = settings?.freeTimes
    ? ` There ${settings.freeTimes === 1 ? "is 1 free time" : `are ${settings.freeTimes} free times`} now.`
    : nothingFree ? " There are no free times now, so add some first." : "";
  if (changeRequest) {
    return (
      <PortalAlert tone="warning">
        <p>{status === "booked" ? `${name} can't make this time.` : `None of the times suit ${name}.`}</p>
        <p className="mt-1 whitespace-pre-wrap break-words font-normal">&ldquo;{changeRequest.note}&rdquo;</p>
        <p className="mt-1 font-normal">Let them book again to choose another time.{free}</p>
      </PortalAlert>
    );
  }
  if (status === "to_book") {
    return nothingFree ? (
      <PortalAlert tone="warning">
        {name} has nothing to choose from. <CampaignInterviewLink campaignId={interview.campaign.id} to="interview-times">Add some times to the campaign</CampaignInterviewLink>, or
        ask the assessors to.
      </PortalAlert>
    ) : (
      <p>{name} has been asked to choose a time.{free}</p>
    );
  }
  if (status === "no_show") {
    return <p>An assessor marked that {name} didn&apos;t turn up. You can send them to interview again, or decide without one.</p>;
  }
  if (status !== "booked") return null;
  const allow = <div className="mt-3"><AllowOneAssessor assignmentId={assignmentId} interview={interview} onChange={onChange} /></div>;
  if (alone.askedAt && !alone.allowed && !interview.startedAt) {
    return (
      <PortalAlert tone="warning">
        <p>Only one assessor is there, and they&apos;re asking to go ahead without a second. They can&apos;t start until you allow it.</p>
        {allow}
      </PortalAlert>
    );
  }
  const on = people.filter((person) => person.status === "asked" || person.status === "conducting").length;
  if (on === 0) {
    return <PortalAlert tone="warning">Nobody is on this interview. It&apos;s still booked, so add two assessors or call it off.</PortalAlert>;
  }
  if (on < ASSESSORS_NEEDED && !alone.allowed && !interview.startedAt) {
    return (
      <PortalAlert tone="warning">
        <p>Only one assessor is on this interview, and it needs two. Add another, or allow it to go ahead with one.</p>
        {allow}
      </PortalAlert>
    );
  }
  return hasStarted(interview) ? <p>The assessors haven&apos;t handed in a result yet.</p> : null;
}

/** Why it could go ahead with one assessor, if it did. */
function WentAheadAlone({ interview }: { interview: ManagerInterview }) {
  const { allowed } = interview.alone;
  if (!allowed || (interview.startedAt && conductors(interview).length >= ASSESSORS_NEEDED)) return null;
  return (
    <p className="rounded-md border border-border bg-muted/30 p-3">
      {allowed.by} allowed one assessor: <span className="whitespace-pre-wrap break-words">{allowed.reason}</span>
    </p>
  );
}

function Actions({ interview, assignmentId, name, onChange }: { interview: ManagerInterview; assignmentId: string; name: string; onChange: () => void }) {
  const [changing, setChanging] = useState(false);
  const [confirming, setConfirming] = useState<"cancel" | "rebook" | null>(null);
  const { busy, error, change } = useInterviewChange(assignmentId, onChange);
  const { id, status, startsAt, changeRequest } = interview;
  const booked = status === "booked";
  // The time on this page, so it's refused if they've booked another since.
  const body = { startsAt };
  const rebook = () => void change(`/${id}/rebooking`, { method: "POST", body }).then(() => setConfirming(null));
  return (
    <div className="space-y-4">
      {error ? <p role="alert" className="text-destructive">{error}</p> : null}
      {confirming ? (
        <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
          <p>
            {confirming === "cancel"
              ? `Call off this interview?${booked ? ` ${name} and the assessors are told it isn't going ahead.` : ""}`
              : `Let ${name} choose another time? They lose the time they have, and the assessors are told.`}
          </p>
          <div className="flex flex-wrap gap-2">
            {confirming === "cancel" ? (
              <Button type="button" variant="destructive" className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => void change(`/${id}`, { method: "DELETE", body }).then(() => setConfirming(null))}>
                Call it off
              </Button>
            ) : (
              <Button type="button" className="min-h-11 sm:min-h-9" disabled={busy} onClick={rebook}>
                Let them book again
              </Button>
            )}
            <Button type="button" variant="ghost" className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => setConfirming(null)}>
              Leave it as it is
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {booked || changeRequest ? (
            <Button
              type="button"
              variant={changeRequest ? "default" : "outline"}
              className="min-h-11 sm:min-h-9"
              disabled={busy}
              // They asked for it, or have nothing booked to lose.
              onClick={() => (changeRequest ? rebook() : setConfirming("rebook"))}
            >
              Let them book again
            </Button>
          ) : null}
          {booked ? (
            <Button type="button" variant="outline" className="min-h-11 sm:min-h-9" aria-expanded={changing} disabled={busy} onClick={() => setChanging((open) => !open)}>
              Change assessors
            </Button>
          ) : null}
          {hasStarted(interview) ? null : (
            <Button type="button" variant="outline" className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => setConfirming("cancel")}>
              Call it off
            </Button>
          )}
        </div>
      )}
      {booked && changing ? <ChangeAssessors assignmentId={assignmentId} interview={interview} onChange={onChange} /> : null}
    </div>
  );
}

function Earlier({ interviews }: { interviews: ManagerInterview[] }) {
  if (interviews.length === 0) return null;
  const label = (status: InterviewStatus) => (status === "cancelled" ? "Called off" : status === "no_show" ? INTERVIEW_STAGES.no_show : INTERVIEW_STAGES.result);
  return (
    <details className="border-t border-border pt-4">
      <summary className="cursor-pointer font-medium text-primary">Earlier interviews ({interviews.length})</summary>
      <ul className="mt-3 space-y-3">
        {interviews.map((interview) => (
          <li key={interview.id} className="rounded-md border border-border p-3">
            <p className="font-medium">
              {label(interview.status)}
              <span className="font-normal text-muted-foreground"> · {interview.startsAt ? interviewWhen(interview.startsAt) : "Never booked"} · {INTERVIEW_METHODS[interview.method].label}</span>
            </p>
            {hasResult(interview) ? <div className="mt-3"><InterviewOutcome interview={interview} /></div> : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** A candidate's interviews, on the hiring manager's page about them. */
export function CandidateInterviews({
  assignmentId,
  candidateName,
  interviews,
  onChange,
}: {
  assignmentId: string;
  candidateName: string;
  interviews: ManagerInterview[];
  /** Loads the page again. */
  onChange: () => void;
}) {
  const { current, others } = currentInterview(interviews);
  if (interviews.length === 0) return null;
  const stage = current && stageOf(current);
  const over = current && (hasResult(current) || current.status === "no_show");
  return (
    <section id="interview" aria-labelledby="interview-title" className="scroll-mt-24 space-y-4 rounded-lg border border-border bg-card p-5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="interview-title" className="text-lg font-semibold">Interview</h2>
        {current && stage ? (
          <span className={portalToneBadge(stage === "result" ? "complete" : stage === "no_show" ? "closed" : "pending")}>
            {current.status === "correcting" ? "Being corrected" : INTERVIEW_STAGES[stage]}
          </span>
        ) : null}
      </div>
      {current ? (
        <>
          {current.decidedAt ? null : <Situation interview={current} name={candidateName} assignmentId={assignmentId} onChange={onChange} />}
          {hasResult(current) ? <InterviewOutcome interview={current} /> : null}
          <WentAheadAlone interview={current} />
          <Plan interview={current} />
          {hasResult(current) ? null : <People interview={current} />}
          {over || current.decidedAt ? null : (
            <InterviewQuestions interview={current} second={others.some(hasResult)} assignmentId={assignmentId} name={candidateName} onChange={onChange} />
          )}
          {over || current.decidedAt ? null : <Actions interview={current} assignmentId={assignmentId} name={candidateName} onChange={onChange} />}
        </>
      ) : (
        <p>Their interview was called off.</p>
      )}
      <Earlier interviews={others} />
    </section>
  );
}
