"use client";

import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { portalToneBadge } from "@/components/dashboard/portal/portal-ui";
import { canType, conductors, missingItems, nameOf, outcomeOf, REASON_LIMIT, RESULT_LABEL, unusualResult } from "@/lib/interviews/form";
import type { InterviewRoom } from "@/lib/interviews/room";
import { formatInterviewDate, formatInterviewTime } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";
import type { InterviewForm, InterviewRecord, InterviewResult, InterviewRoomRecord, QuestionSet, PassOrFail } from "@/types/interview.types";

type Props = {
  record: InterviewRoomRecord;
  questions: QuestionSet;
  form: InterviewForm;
  room: InterviewRoom;
  busy: boolean;
  onOpenQuestion: (questionId: string) => void;
};

const list = new Intl.ListFormat("en-GB");
const when = (iso: string) => `${formatInterviewDate(iso)}, ${formatInterviewTime(iso)}`;

function Choice<T extends InterviewResult>({ id, label, options, value, disabled, onChange }: { id: string; label: string; options: readonly T[]; value: T | null; disabled?: boolean; onChange: (value: T) => void }) {
  return (
    <>
      <p id={id} className="text-sm font-semibold">{label}</p>
      <RadioGroup aria-labelledby={id} value={value ?? ""} disabled={disabled} onValueChange={(next) => onChange(next as T)} className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option} className={cn("flex min-h-10 items-center gap-2 rounded-md border px-3.5 text-sm", value === option ? "border-primary bg-primary/10 font-medium" : "border-border", !disabled && "cursor-pointer hover:bg-muted/40")}>
            <RadioGroupItem value={option} className="disabled:cursor-default disabled:opacity-100" />{RESULT_LABEL[option]}
          </label>
        ))}
      </RadioGroup>
    </>
  );
}

export function ScoreList({ questions: { areas, questions }, scores, onOpenQuestion }: { questions: QuestionSet; scores: InterviewForm["scores"]; onOpenQuestion?: (questionId: string) => void }) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card">
      {areas.map((area) => {
        const { score, reason } = scores[area.id] ?? { score: null, reason: "" };
        const question = questions.find((item) => item.areaId === area.id);
        return (
          <li key={area.id} className="flex items-start gap-3 p-3.5 text-sm">
            <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-md border font-semibold tabular-nums", score === null ? "border-border text-muted-foreground" : "border-primary/30 bg-primary/10")}>
              <span className="sr-only">Score </span>{score ?? "–"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{area.title}</p>
              <p className="whitespace-pre-wrap break-words text-muted-foreground">{reason.trim() || "No reason yet"}</p>
            </div>
            {onOpenQuestion && question ? <Button type="button" size="sm" variant="ghost" onClick={() => onOpenQuestion(question.id)}>Open<span className="sr-only"> {area.title}</span></Button> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Before it's submitted: check the scores, agree one result, send it. */
function AgreeResult({ record, questions, form, room, busy, onOpenQuestion }: Props) {
  const typing = canType(record, record.me);
  const missing = missingItems(questions, form);
  const others = conductors(record).filter(({ id }) => id !== record.me);
  const unusual = unusualResult(questions, form);
  return (
    <>
      {record.status === "correcting" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/45 bg-warning/10 px-4 py-3 text-sm">
          <p>
            <strong>{nameOf(record, record.corrections.at(-1)!.by)} is correcting this record.</strong> The original is kept.
          </p>
          {typing ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                room.discardTyping();
                void room.act("/correction", { method: "DELETE" });
              }}
            >
              Cancel the correction
            </Button>
          ) : null}
        </div>
      ) : null}
      <section>
        <h2 className="mb-2 text-base font-semibold">Check the scores</h2>
        <ScoreList questions={questions} scores={form.scores} onOpenQuestion={onOpenQuestion} />
      </section>
      <section className="rounded-lg border border-border bg-card p-4">
        <Choice
          id="overall-result"
          label="Overall result"
          options={conductors(record).length > 1 ? (["pass", "fail", "not_agreed"] as const) : (["pass", "fail"] as const)}
          value={form.result}
          disabled={!typing}
          onChange={(result) => room.edit((current) => ({ ...current, result }))}
        />
        {form.result === "not_agreed" ? <p className="mt-2 text-sm text-muted-foreground">After you submit, each of you adds your own view. The hiring manager decides.</p> : null}
        {unusual ? <p role="status" className="mt-3 rounded-md border border-warning/45 bg-warning/10 px-4 py-3 text-sm">{unusual} Say why in the reason below. The hiring manager will see this.</p> : null}
        <label htmlFor="overall-reason" className="mt-4 block text-sm font-semibold">{unusual ? `Why is it still a ${RESULT_LABEL[form.result!]}?` : "Reason"}</label>
        <Textarea
          id="overall-reason"
          value={form.resultReason}
          readOnly={!typing}
          maxLength={REASON_LIMIT}
          onChange={(event) => room.edit((current) => ({ ...current, resultReason: event.target.value }))}
          className="mt-1.5 min-h-[88px] text-sm leading-6"
        />
      </section>
      {missing.length > 0 ? (
        <section className="rounded-lg border border-border bg-card p-4 text-sm">
          <h2 className="font-semibold">Still to do before you can submit</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {missing.map(({ questionId, text }) => (
              <li key={text}>
                {questionId ? <button type="button" onClick={() => onOpenQuestion(questionId)} className="text-left text-primary hover:underline">{text}</button> : text}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {typing ? (
        <div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" className="min-h-11" disabled={busy || missing.length > 0}>Submit the result</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {form.result === "not_agreed" ? "Are you sure you want to confirm that you don't agree?" : `Are you sure you want to confirm the result as ${form.result ? RESULT_LABEL[form.result] : ""}?`}
                </AlertDialogTitle>
                <AlertDialogDescription>{unusual ? `${unusual} The hiring manager will see your reason.` : "This locks the form."}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void room.act("/submissions", { body: ({ formVersion }: InterviewRoomRecord) => ({ formVersion }) })}>Confirm</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <p className="mt-2 text-sm text-muted-foreground">
            This locks the form.{others.length > 0 ? ` ${list.format(others.map(({ name }) => name))} will be asked to ${form.result === "not_agreed" ? "add their own view" : "confirm it"}.` : ""}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">The person typing submits the result.</p>
      )}
    </>
  );
}

/** Confirm on your own login, or say what you think instead. */
function YourView({ record, room, busy }: Pick<Props, "record" | "room" | "busy">) {
  const result = record.form.result!;
  const [disagreeing, setDisagreeing] = useState(false);
  const [mine, setMine] = useState<PassOrFail | null>(null);
  const [reason, setReason] = useState("");
  const answer = (agrees: boolean, view: PassOrFail, why: string) =>
    void room.act("/views", { body: { submissionId: record.submission!.id, agrees, result: view, reason: why } });

  return (
    <section aria-label="Your view" className="rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm">
      {result !== "not_agreed" && !disagreeing ? (
        <>
          <h2 className="font-semibold">Do you agree with this result?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" disabled={busy}>Confirm the result</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Confirm the result as {RESULT_LABEL[result]}?</AlertDialogTitle>
                  <AlertDialogDescription>You&apos;re agreeing to it on your own login. To change it afterwards, the record has to be corrected and everyone confirms again.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => answer(true, result, "")}>Confirm</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setDisagreeing(true)}>I don&apos;t agree</Button>
          </div>
        </>
      ) : (
        <>
          <Choice id="your-view" label="Your view" options={["pass", "fail"] as const} value={mine} onChange={setMine} />
          <label htmlFor="your-reason" className="mt-4 block font-semibold">Your reason</label>
          <Textarea id="your-reason" value={reason} maxLength={REASON_LIMIT} onChange={(event) => setReason(event.target.value)} className="mt-1.5 min-h-[72px] bg-background text-sm leading-6" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" disabled={busy || !mine || !reason.trim()} onClick={() => answer(false, mine!, reason)}>Save your view</Button>
            {disagreeing ? <Button type="button" variant="ghost" onClick={() => setDisagreeing(false)}>Back</Button> : null}
          </div>
        </>
      )}
    </section>
  );
}

function StartCorrection({ room, busy }: Pick<Props, "room" | "busy">) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) return <Button type="button" variant="outline" onClick={() => setOpen(true)}>Correct this record</Button>;
  return (
    <section className="rounded-lg border border-border bg-card p-4 text-sm">
      <label htmlFor="correction-reason" className="font-semibold">Why does it need correcting?</label>
      <Textarea id="correction-reason" value={reason} maxLength={REASON_LIMIT} onChange={(event) => setReason(event.target.value)} className="mt-1.5 min-h-[72px] text-sm leading-6" />
      <p className="mt-2 text-muted-foreground">The original is kept, and everyone confirms the corrected result again.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" disabled={busy || !reason.trim()} onClick={() => void room.act("/correction", { body: { reason } })}>Start correcting</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </section>
  );
}

/** Everyone's answer to a result that's been handed in. */
export function AssessorViews({ record, views }: { record: InterviewRecord; views: InterviewRecord["views"] }) {
  // Someone who left after giving their view still gave it.
  const answering = record.people.filter(({ id, status }) => status === "conducting" || views[id]);
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
      {answering.map(({ id, name, isManager }) => {
        const view = views[id];
        return (
          <li key={id} className="p-3.5">
            <span className="font-medium">{name}</span>
            {isManager ? <span className="text-muted-foreground"> (also a hiring manager on this campaign)</span> : null}
            <span className="text-muted-foreground">: {!view ? "hasn't answered yet" : view.agrees ? "confirmed" : RESULT_LABEL[view.result]}</span>
            {view?.reason ? <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{view.reason}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Each result that was corrected, and why. */
export function PastVersions({ record, questions }: { record: InterviewRecord; questions: QuestionSet }) {
  if (record.corrections.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold">Corrections</h2>
      <ul className="space-y-2">
        {record.corrections.map((correction) => (
          <li key={correction.at} className="rounded-lg border border-border bg-card p-4 text-sm">
            <p className="break-words"><strong>{nameOf(record, correction.by)}</strong>, {when(correction.at)}: {correction.reason}</p>
            <details className="mt-2">
              <summary className="cursor-pointer font-medium text-primary">See the original</summary>
              <div className="mt-3 space-y-3">
                <p className="whitespace-pre-wrap break-words"><strong>{RESULT_LABEL[correction.original.form.result!]}.</strong> {correction.original.form.resultReason}</p>
                <ScoreList questions={questions} scores={correction.original.form.scores} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** After it's submitted: read-only, with everyone's answer. */
function SubmittedResult({ record, questions, room, busy, onOpenQuestion }: Props) {
  const { form, submission, views, decidedAt } = record;
  const { status, waitingFor } = outcomeOf(record);
  const heading = status === "not_agreed" ? "Not agreed" : RESULT_LABEL[form.result!];
  const waiting = waitingFor.length > 0 ? `Waiting for ${list.format(waitingFor.map((id) => nameOf(record, id)))}.` : "";
  const summary =
    decidedAt ? "The hiring manager has decided, so this record can't be changed."
    : status === "not_agreed" ? `The hiring manager will see each view and decide. ${waiting}`
    : status === "waiting" ? `${waiting} The hiring manager can carry on without them.`
    : Object.keys(views).length > 1 ? "Everyone has confirmed. It's with the hiring manager." : "It's with the hiring manager.";
  return (
    <>
      <section className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-semibold">{heading}</h2>
          <span className={portalToneBadge(status === "agreed" || decidedAt ? "complete" : "pending")}>{decidedAt ? "Decided" : status === "agreed" ? "Complete" : status === "waiting" ? "Waiting" : "Hiring manager to decide"}</span>
        </div>
        <p role="status" className="mt-1 text-sm text-muted-foreground">{summary}</p>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm">{form.resultReason}</p>
        <p className="mt-3 text-xs text-muted-foreground">Submitted by {nameOf(record, submission!.by)}, {when(submission!.at)}</p>
      </section>
      {/* Starts again if it's corrected while they're answering. */}
      {waitingFor.includes(record.me) && !decidedAt ? <YourView key={submission!.id} record={record} room={room} busy={busy} /> : null}
      <section>
        <h2 className="mb-2 text-base font-semibold">What each assessor said</h2>
        <AssessorViews record={record} views={views} />
      </section>
      <section>
        <h2 className="mb-2 text-base font-semibold">Scores</h2>
        <ScoreList questions={questions} scores={form.scores} onOpenQuestion={onOpenQuestion} />
      </section>
      <PastVersions record={record} questions={questions} />
      {decidedAt ? null : <StartCorrection room={room} busy={busy} />}
    </>
  );
}

export function InterviewReview(props: Props) {
  return props.record.submission ? <SubmittedResult {...props} /> : <AgreeResult {...props} />;
}
