"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canType, isBeingCorrected, switchMethod } from "@/lib/assessor/interview-record";
import { assessorName, getArea, questionsFor, type Stage2Interview } from "@/lib/assessor/stage2-fixtures";
import { assessorDemoPaths } from "@/lib/assessor-nav";
import { cn } from "@/lib/utils";
import { CallPane } from "./call-pane";
import { InterviewReview } from "./interview-review";
import { PeopleStrip } from "./people-strip";
import { QuestionForm } from "./question-form";
import { formatInterviewTime, useInterviewRecord } from "./use-interview-record";

/** Prototype only: stands in for each assessor signing in on their own screen. */
function ViewingAs({ interview, viewerId }: { interview: Stage2Interview; viewerId: string }) {
  const router = useRouter();
  const other = interview.assessorIds.find((id) => id !== viewerId);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning/45 bg-warning/10 px-4 py-1.5 text-xs">
      <strong>Prototype</strong>
      <label className="flex items-center gap-2">
        Viewing as
        <select
          value={viewerId}
          onChange={(event) => router.replace(assessorDemoPaths.room(interview.id, event.target.value))}
          className="h-7 rounded-md border border-input bg-background px-2 text-xs"
        >
          {interview.assessorIds.map((id) => <option key={id} value={id}>{assessorName(id)}</option>)}
        </select>
      </label>
      {other ? (
        <a href={assessorDemoPaths.room(interview.id, other)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
          Open {assessorName(other)}&apos;s screen in a new tab<ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      ) : null}
      <span className="text-muted-foreground">Fictional candidate and made-up questions. Kept in this browser only.</span>
    </div>
  );
}

/** Each assessor reads at their own pace. A refresh brings them back to the same place. */
function useStep(interviewId: string, reviewStep: number) {
  const key = `ctrl-assessor-prototype-step:${interviewId}`;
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

export function InterviewRoom({ interview, viewerId }: { interview: Stage2Interview; viewerId: string }) {
  const questions = questionsFor(interview);
  const reviewStep = questions.length;
  const { record, change, saveFailed } = useInterviewRecord(interview);
  const [step, go] = useStep(interview.id, reviewStep);
  const formTop = useRef<HTMLDivElement>(null);
  const submitted = record.submission !== null;
  const typing = canType(record, viewerId);
  const question = questions[step];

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
    <div className="flex h-screen flex-col bg-background text-foreground">
      <ViewingAs interview={interview} viewerId={viewerId} />
      <header className="flex min-h-14 items-center gap-4 border-b border-border bg-card px-4">
        <Link href={assessorDemoPaths.interviews} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />Interviews
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{interview.candidate.name}</h1>
          <p className="truncate text-xs text-muted-foreground">{interview.role}</p>
        </div>
        <p role="status" className={cn("text-xs tabular-nums", saveFailed ? "font-semibold text-destructive" : "text-muted-foreground")}>
          {saveFailed ? "Not saved. Keep this page open." : record.savedAt ? `Saved ${formatInterviewTime(record.savedAt)}` : ""}
        </p>
        {submitted || step === reviewStep ? null : (
          <Button type="button" className="min-h-9" onClick={() => goTo(reviewStep)}>Finish and review</Button>
        )}
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-cols-2 lg:grid-rows-1">
        <CallPane
          interview={interview}
          method={record.method}
          finished={submitted || isBeingCorrected(record)}
          onMethodChange={(method) => change((current) => switchMethod(interview, current, viewerId, method))}
        />

        <section aria-label="Interview form" className="flex min-h-0 min-w-0 flex-col border-t border-border lg:border-l lg:border-t-0">
          <PeopleStrip interview={interview} record={record} viewerId={viewerId} change={change} />
          <nav aria-label="Interview steps" className="overflow-x-auto border-b border-border bg-muted/25 px-4 py-3">
            <ol className="flex gap-2">
              {[...questions.map((item, index) => ({ title: `Q${index + 1}`, detail: getArea(item.areaId).title })), { title: "Review", detail: submitted ? "Result" : "Agree the result" }].map(({ title, detail }, index) => {
                const current = index === step;
                return (
                  <li key={title} className="min-w-20 flex-1">
                    <button
                      type="button"
                      onClick={() => goTo(index)}
                      aria-current={current ? "step" : undefined}
                      className={cn(
                        "w-full rounded-md border px-2.5 py-2 text-left transition-colors",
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

          <div ref={formTop} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {submitted || typing ? null : (
              <p role="status" className="rounded-md border border-info/40 bg-info/10 px-4 py-2.5 text-sm">
                {record.typistId
                  ? `${assessorName(record.typistId)} is typing. You're seeing it live.`
                  : "Nobody is typing yet. Press “Start typing” to fill in the form."}
              </p>
            )}
            {question ? (
              <QuestionForm key={question.id} question={question} number={step + 1} record={record} viewerId={viewerId} change={change} />
            ) : (
              <InterviewReview interview={interview} record={record} viewerId={viewerId} change={change} onOpenQuestion={(id) => goTo(questions.findIndex((item) => item.id === id))} />
            )}
          </div>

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
        </section>
      </div>
    </div>
  );
}
