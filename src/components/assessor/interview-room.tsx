"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ASSESSOR_HOME } from "@/lib/assessor-nav";
import { canType, isOpen, isWaitingToStart, nameOf, writtenOnlyIn } from "@/lib/interviews/form";
import type { InterviewRoom, RoomState } from "@/lib/interviews/room";
import { formatInterviewDate, formatInterviewTime, formatTimeRange } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";
import type { InterviewRoomRecord } from "@/types/interview.types";
import { InterviewCandidate } from "./interview-candidate";
import { InterviewReview } from "./interview-review";
import { InterviewStart } from "./interview-start";
import { PeopleStrip } from "./people-strip";
import { QuestionForm } from "./question-form";
import { useInterviewRoom } from "./use-interview-room";

/** Each assessor reads at their own pace. A refresh brings them back to the same place. */
function useStep(interviewId: string, reviewStep: number) {
  const key = `ctrl-interview-step:${interviewId}`;
  const [step, setStep] = useState(0);
  useEffect(() => {
    try {
      setStep(Math.min(Number(window.sessionStorage.getItem(key)) || 0, reviewStep));
    } catch {
      // Storage unavailable: start at the first question.
    }
  }, [key, reviewStep]);
  const go = (next: number) => {
    setStep(next);
    try {
      window.sessionStorage.setItem(key, String(next));
    } catch {
      // Storage unavailable.
    }
  };
  return [step, go] as const;
}

/** Whether what's on screen is saved, or up to date for those following along. */
function SaveStatus({ unsaved, savedAt, connection }: Pick<RoomState, "unsaved" | "savedAt" | "connection">) {
  const failing = connection !== "ok";
  return (
    <p role="status" className={cn("text-xs tabular-nums", failing ? "font-semibold text-destructive" : "text-muted-foreground")}>
      {failing
        ? unsaved
          ? "Not saved. Keep this page open."
          : "Can't reach CTRL. Trying again…"
        : unsaved
          ? "Saving…"
          : savedAt
            ? `Saved ${formatInterviewTime(savedAt)}`
            : ""}
    </p>
  );
}

const WHY_LOST = {
  taken_over: "Someone else started typing before your last changes were saved.",
  other_window: "You also have this interview open somewhere else, and typed there.",
  closed: "The form was closed before your last changes were saved.",
};

/** What was typed but couldn't be saved, so it can be copied back in. */
function LostTyping({ lost, record, onClose }: { lost: NonNullable<RoomState["lost"]>; record: InterviewRoomRecord; onClose: () => void }) {
  const written = record.questions ? writtenOnlyIn(record.questions, lost.form, record.form) : [];
  return (
    <div role="alert" className="space-y-3 rounded-md border border-warning/45 bg-warning/10 p-4 text-sm">
      <p>
        <strong>{WHY_LOST[lost.why]}</strong> {written.length > 0 ? "This is what you had written:" : "Check your ticks and scores."}
      </p>
      {written.map(({ title, text }) => (
        <div key={title}>
          <p className="font-medium">{title}</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words rounded-md border border-border bg-background p-2.5">{text}</p>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" className="h-10 sm:h-9" onClick={onClose}>Close</Button>
    </div>
  );
}

/** Why the form can't be filled in by this person right now, if it can't. */
function Notice({ record, room, busy }: { record: InterviewRoomRecord; room: InterviewRoom; busy: boolean }) {
  if (record.submission || canType(record, record.me)) return null;
  const box = "rounded-md border border-info/40 bg-info/10 px-4 py-2.5 text-sm";
  if (record.decidedAt) {
    return <p role="status" className={box}>The hiring manager has already decided about {record.candidateName}, so this can&apos;t be filled in.</p>;
  }
  if (record.status === "no_show") {
    return (
      <div role="status" className={cn(box, "flex flex-wrap items-center justify-between gap-3")}>
        <p>Marked as not turning up. The hiring manager decides what happens next.</p>
        <Button type="button" size="sm" variant="outline" className="h-10 sm:h-9" disabled={busy} onClick={() => void room.act("/no-show", { method: "PUT", body: { noShow: false } })}>They did turn up</Button>
      </div>
    );
  }
  return (
    <p role="status" className={box}>
      {record.typistId ? `${nameOf(record, record.typistId)} is typing. You're seeing it live.` : "Nobody is typing yet. Press “Start typing” to fill in the form."}
    </p>
  );
}

function Room({ record, form, room, busy, problem, lost, connection, unsaved, savedAt }: { record: InterviewRoomRecord; form: NonNullable<RoomState["form"]>; room: InterviewRoom } & RoomState) {
  const set = record.questions;
  const questions = set?.questions ?? [];
  const reviewStep = questions.length;
  const [step, go] = useStep(record.id, reviewStep);
  const [side, setSide] = useState<"form" | "candidate">("form");
  const formTop = useRef<HTMLDivElement>(null);
  const submitted = record.submission !== null;
  const question = questions[step];
  const area = set?.areas.find(({ id }) => id === question?.areaId);

  const goTo = (next: number) => {
    go(next);
    formTop.current?.scrollTo({ top: 0 });
  };

  // A submitted interview opens on its result, on every screen.
  useEffect(() => {
    if (submitted) go(reviewStep);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it's submitted
  }, [submitted, reviewStep]);

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex min-h-14 items-center gap-3 border-b border-border bg-card px-4 sm:gap-4">
        <Link
          href={ASSESSOR_HOME}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          onClick={(event) => {
            if (unsaved && connection !== "ok" && !window.confirm("Your last changes aren't saved, and will be lost if you leave. Leave anyway?")) event.preventDefault();
          }}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /><span className="sr-only sm:not-sr-only">Interviews</span>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{record.candidateName}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {record.role}{record.startsAt && record.endsAt ? ` · ${formatInterviewDate(record.startsAt)}, ${formatTimeRange(record.startsAt, record.endsAt)}` : ""}
          </p>
        </div>
        <SaveStatus unsaved={unsaved} savedAt={savedAt} connection={connection} />
        {!set || !isOpen(record) || isWaitingToStart(record) || step === reviewStep ? null : (
          <Button type="button" className="hidden min-h-9 sm:inline-flex" onClick={() => goTo(reviewStep)}>Finish and review</Button>
        )}
      </header>
      {connection === "signed_out" ? (
        <p role="alert" className="border-b border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm">
          <strong>You&apos;ve been signed out.</strong> Keep this page open and{" "}
          <a href="/auth/login" target="_blank" rel="noreferrer" className="font-medium text-primary underline">sign in again in a new tab</a>. This page then carries on, with everything you&apos;ve typed.
        </p>
      ) : null}
      {problem ? (
        <div role="alert" className="flex items-center justify-between gap-3 border-b border-destructive/40 bg-destructive/10 px-4 py-2 text-sm">
          <p>{problem}</p>
          <Button type="button" size="sm" variant="ghost" className="h-10 shrink-0 sm:h-9" onClick={room.closeProblem}>Close</Button>
        </div>
      ) : null}
      {/* Side by side on a laptop. There's only room for one on a phone. */}
      <div role="group" aria-label="Show" className="grid grid-cols-2 border-b border-border bg-card lg:hidden">
        {(["form", "candidate"] as const).map((one) => (
          <button key={one} type="button" aria-pressed={side === one} onClick={() => setSide(one)} className={cn("min-h-11 border-b-2 text-sm font-medium", side === one ? "border-primary" : "border-transparent text-muted-foreground")}>
            {one === "form" ? "Interview form" : "Candidate"}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
        <div className={cn("min-h-0 min-w-0 flex-col lg:flex", side === "candidate" ? "flex" : "hidden")}>
          <InterviewCandidate record={record} room={room} busy={busy} />
        </div>
        <section aria-label="Interview form" className={cn("min-h-0 min-w-0 flex-col border-border lg:flex lg:border-l", side === "form" ? "flex" : "hidden")}>
          <PeopleStrip record={record} room={room} busy={busy} />
          {set ? (
            <nav aria-label="Interview steps" className="overflow-x-auto border-b border-border bg-muted/25 px-4 py-3">
              <ol className="flex gap-2">
                {[...questions.map((item, index) => ({ title: `Q${index + 1}`, detail: set.areas.find(({ id }) => id === item.areaId)?.title ?? "" })), { title: "Review", detail: submitted ? "Result" : "Agree the result" }].map(({ title, detail }, index) => {
                  const current = index === step;
                  return (
                    <li key={title} className="min-w-20 flex-1">
                      <button
                        type="button"
                        onClick={() => goTo(index)}
                        aria-current={current ? "step" : undefined}
                        className={cn(
                          "min-h-11 w-full rounded-md border px-2.5 py-2 text-left transition-colors",
                          current ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted/40",
                        )}
                      >
                        <span className="block text-xs font-semibold">{title}</span>
                        <span className={cn("block truncate text-[11px]", current ? "text-primary-foreground/85" : "text-muted-foreground")}>{detail}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          ) : null}

          <div ref={formTop} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {lost ? <LostTyping lost={lost} record={record} onClose={room.closeLost} /> : null}
            {!set ? null : isWaitingToStart(record) ? <InterviewStart record={record} room={room} busy={busy} /> : <Notice record={record} room={room} busy={busy} />}
            {!set ? (
              <p role="status" className="rounded-md border border-info/40 bg-info/10 px-4 py-2.5 text-sm">CTRL hasn&apos;t added the interview questions yet, so there&apos;s nothing to fill in.</p>
            ) : question && area ? (
              <QuestionForm key={question.id} question={question} area={area} number={step + 1} maxScore={set.maxScore} form={form} locked={!canType(record, record.me)} edit={room.edit} />
            ) : (
              <InterviewReview record={record} questions={set} form={form} room={room} busy={busy} onOpenQuestion={(id) => goTo(questions.findIndex((item) => item.id === id))} />
            )}
          </div>

          {set ? (
            <div className="flex items-center justify-between gap-2 border-t border-border bg-card px-4 py-3">
              <Button type="button" variant="outline" className="min-h-10" disabled={step === 0} onClick={() => goTo(step - 1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />Previous
              </Button>
              <span className="text-xs tabular-nums text-muted-foreground">{question ? `Question ${step + 1} of ${questions.length}` : "Review"}</span>
              {/* Kept in place but hidden on the last step, so the row doesn't jump. */}
              <Button type="button" className={cn("min-h-10", !question && "invisible")} onClick={() => goTo(step + 1)}>
                {step < questions.length - 1 ? "Next question" : "Review"}<ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

/** The interview room: the candidate on one side, and the form everyone shares on the other. */
export function InterviewRoomScreen({ interviewId }: { interviewId: string }) {
  const { room, ...state } = useInterviewRoom(interviewId);
  const { record, form, closed, connection, lost } = state;
  if (record && form && !closed) return <Room {...state} record={record} form={form} room={room} />;
  return (
    <main className="mx-auto max-w-lg space-y-4 p-6 pt-16 text-sm">
      {closed ? (
        <>
          <h1 className="text-lg font-semibold">{closed}</h1>
          {record && lost ? <LostTyping lost={lost} record={record} onClose={room.closeLost} /> : null}
          <Button asChild variant="outline" className="h-11"><Link href={ASSESSOR_HOME}>Back to your interviews</Link></Button>
        </>
      ) : connection === "ok" ? (
        <p role="status" className="text-muted-foreground">Opening the interview…</p>
      ) : (
        <p role="alert">{connection === "signed_out" ? <>You&apos;ve been signed out. <a href="/auth/login" className="font-medium text-primary underline">Sign in again</a>.</> : "Can't reach CTRL. Trying again…"}</p>
      )}
    </main>
  );
}
