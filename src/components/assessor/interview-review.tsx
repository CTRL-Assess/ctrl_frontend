"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { portalToneBadge } from "@/components/dashboard/portal/portal-ui";
import {
  cancelCorrection,
  canType,
  isBeingCorrected,
  missingItems,
  outcomeOf,
  recordView,
  scoreFor,
  setResult,
  startCorrection,
  submitResult,
  type Correction,
  type InterviewRecord,
  type InterviewResult,
  type Recommendation,
} from "@/lib/assessor/interview-record";
import { areasFor, assessorName, getArea, questionsFor, type Stage2Interview } from "@/lib/assessor/stage2-fixtures";
import { cn } from "@/lib/utils";
import { formatInterviewDate, formatInterviewTime } from "./use-interview-record";

type Props = {
  interview: Stage2Interview;
  record: InterviewRecord;
  viewerId: string;
  change: (apply: (current: InterviewRecord) => InterviewRecord) => void;
  onOpenQuestion: (questionId: string) => void;
};

const RESULT_LABEL: Record<InterviewResult, string> = {
  recommended: "Recommended for hire",
  not_recommended: "Not recommended",
  not_agreed: "We don't agree",
};

const names = (ids: string[]) => new Intl.ListFormat("en-GB").format(ids.map(assessorName));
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

function ScoreList({ interview, scores, onOpenQuestion }: { interview: Stage2Interview; scores: InterviewRecord["scores"]; onOpenQuestion?: (questionId: string) => void }) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card">
      {areasFor(interview).map((area) => {
        const { score, reason } = scores[area.id] ?? { score: null, reason: "" };
        const question = questionsFor(interview).find((item) => item.areaId === area.id)!;
        return (
          <li key={area.id} className="flex items-start gap-3 p-3.5 text-sm">
            <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-md border font-semibold tabular-nums", score === null ? "border-border text-muted-foreground" : "border-primary/30 bg-primary/10")}>
              <span className="sr-only">Score </span>{score ?? "–"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{getArea(area.id).title}</p>
              <p className="whitespace-pre-wrap break-words text-muted-foreground">{reason.trim() || "No reason yet"}</p>
            </div>
            {onOpenQuestion ? <Button type="button" size="sm" variant="ghost" onClick={() => onOpenQuestion(question.id)}>Open<span className="sr-only"> {area.title}</span></Button> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Before it's submitted: check the scores, agree one result, send it. */
function AgreeResult({ interview, record, viewerId, change, onOpenQuestion }: Props) {
  const typing = canType(record, viewerId);
  const correcting = isBeingCorrected(record);
  const missing = missingItems(interview, record);
  const others = interview.assessorIds.filter((id) => id !== viewerId);
  return (
    <>
      {correcting ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/45 bg-warning/10 px-4 py-3 text-sm">
          <p>
            <strong>{assessorName(record.corrections.at(-1)!.by)} is correcting this record.</strong> The original is kept.
          </p>
          {typing ? <Button type="button" size="sm" variant="outline" onClick={() => change((current) => cancelCorrection(current, viewerId))}>Cancel the correction</Button> : null}
        </div>
      ) : null}
      <section>
        <h2 className="mb-2 text-base font-semibold">Check the scores</h2>
        <ScoreList interview={interview} scores={record.scores} onOpenQuestion={onOpenQuestion} />
      </section>
      <section className="rounded-lg border border-border bg-card p-4">
        <Choice
          id="overall-result"
          label="Overall result"
          options={interview.assessorIds.length > 1 ? (["recommended", "not_recommended", "not_agreed"] as const) : (["recommended", "not_recommended"] as const)}
          value={record.result}
          disabled={!typing}
          onChange={(result) => change((current) => setResult(current, viewerId, { result }))}
        />
        {record.result === "not_agreed" ? <p className="mt-2 text-sm text-muted-foreground">After you submit, each of you adds your own view. The hiring manager decides.</p> : null}
        <label htmlFor="overall-reason" className="mt-4 block text-sm font-semibold">Reason</label>
        <Textarea
          id="overall-reason"
          value={record.resultReason}
          readOnly={!typing}
          onChange={(event) => change((current) => setResult(current, viewerId, { resultReason: event.target.value }))}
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
          <Button type="button" className="min-h-11" disabled={missing.length > 0} onClick={() => change((current) => submitResult(interview, current, viewerId, new Date().toISOString()))}>Submit the result</Button>
          <p className="mt-2 text-sm text-muted-foreground">
            This locks the form.{others.length > 0 ? ` ${names(others)} will be asked to ${record.result === "not_agreed" ? "add their own view" : "confirm it"}.` : ""}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">The person typing submits the result.</p>
      )}
    </>
  );
}

/** Confirm on your own login, or say what you think instead. */
function YourView({ interview, record, viewerId, change }: Omit<Props, "onOpenQuestion">) {
  const result = record.result!;
  const [disagreeing, setDisagreeing] = useState(false);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [reason, setReason] = useState("");
  const answer = (agrees: boolean, view: Recommendation, why: string) =>
    change((current) => recordView(interview, current, viewerId, { agrees, recommendation: view, reason: why, at: new Date().toISOString() }));

  return (
    <section aria-label="Your view" className="rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm">
      {result !== "not_agreed" && !disagreeing ? (
        <>
          <h2 className="font-semibold">Do you agree with this result?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" onClick={() => answer(true, result, "")}>Confirm the result</Button>
            <Button type="button" variant="outline" onClick={() => setDisagreeing(true)}>I don&apos;t agree</Button>
          </div>
        </>
      ) : (
        <>
          <Choice id="your-view" label="Your view" options={["recommended", "not_recommended"] as const} value={recommendation} onChange={setRecommendation} />
          <label htmlFor="your-reason" className="mt-4 block font-semibold">Your reason</label>
          <Textarea id="your-reason" value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 min-h-[72px] bg-background text-sm leading-6" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" disabled={!recommendation || !reason.trim()} onClick={() => answer(false, recommendation!, reason)}>Save your view</Button>
            {disagreeing ? <Button type="button" variant="ghost" onClick={() => setDisagreeing(false)}>Back</Button> : null}
          </div>
        </>
      )}
    </section>
  );
}

function StartCorrection({ interview, viewerId, change }: Pick<Props, "interview" | "viewerId" | "change">) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) return <Button type="button" variant="outline" onClick={() => setOpen(true)}>Correct this record</Button>;
  return (
    <section className="rounded-lg border border-border bg-card p-4 text-sm">
      <label htmlFor="correction-reason" className="font-semibold">Why does it need correcting?</label>
      <Textarea id="correction-reason" value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 min-h-[72px] text-sm leading-6" />
      <p className="mt-2 text-muted-foreground">The original is kept, and everyone confirms the corrected result again.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" disabled={!reason.trim()} onClick={() => change((current) => startCorrection(interview, current, viewerId, reason, new Date().toISOString()))}>Start correcting</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </section>
  );
}

function PastVersions({ interview, corrections }: { interview: Stage2Interview; corrections: Correction[] }) {
  if (corrections.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold">Corrections</h2>
      <ul className="space-y-2">
        {corrections.map((correction) => (
          <li key={correction.at} className="rounded-lg border border-border bg-card p-4 text-sm">
            <p><strong>{assessorName(correction.by)}</strong>, {when(correction.at)}: {correction.reason}</p>
            <details className="mt-2">
              <summary className="cursor-pointer font-medium text-primary">See the original</summary>
              <div className="mt-3 space-y-3">
                <p><strong>{RESULT_LABEL[correction.original.result!]}.</strong> {correction.original.resultReason}</p>
                <ScoreList interview={interview} scores={correction.original.scores} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** After it's submitted: read-only, with everyone's answer. */
function SubmittedResult({ interview, record, viewerId, change, onOpenQuestion }: Props) {
  const { status, waitingFor } = outcomeOf(interview, record);
  const heading = status === "not_agreed" ? "Not agreed" : RESULT_LABEL[record.result!];
  const waiting = waitingFor.length > 0 ? `Waiting for ${names(waitingFor)}.` : "";
  const summary =
    record.decidedAt ? "The hiring manager has decided, so this record can't be changed."
    : status === "not_agreed" ? `The hiring manager will see each view and decide. ${waiting}`
    : status === "waiting" ? `${waiting} The hiring manager can carry on without them.`
    : interview.assessorIds.length > 1 ? "Everyone has confirmed. It's with the hiring manager." : "It's with the hiring manager.";
  return (
    <>
      <section className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-semibold">{heading}</h2>
          <span className={portalToneBadge(status === "agreed" ? "complete" : "pending")}>{status === "agreed" ? "Complete" : status === "waiting" ? "Waiting" : "Hiring manager to decide"}</span>
        </div>
        <p role="status" className="mt-1 text-sm text-muted-foreground">{summary}</p>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm">{record.resultReason}</p>
        <p className="mt-3 text-xs text-muted-foreground">Submitted by {assessorName(record.submission!.by)}, {when(record.submission!.at)}</p>
      </section>
      {waitingFor.includes(viewerId) && !record.decidedAt ? <YourView interview={interview} record={record} viewerId={viewerId} change={change} /> : null}
      <section>
        <h2 className="mb-2 text-base font-semibold">What each assessor said</h2>
        <ul className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
          {interview.assessorIds.map((id) => {
            const view = record.views[id];
            return (
              <li key={id} className="p-3.5">
                <span className="font-medium">{assessorName(id)}</span>
                <span className="text-muted-foreground">: {!view ? "hasn't answered yet" : view.agrees ? "confirmed" : RESULT_LABEL[view.recommendation]}</span>
                {view?.reason ? <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{view.reason}</p> : null}
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h2 className="mb-2 text-base font-semibold">Scores</h2>
        <ScoreList interview={interview} scores={record.scores} onOpenQuestion={onOpenQuestion} />
      </section>
      <PastVersions interview={interview} corrections={record.corrections} />
      {record.decidedAt ? null : <StartCorrection interview={interview} viewerId={viewerId} change={change} />}
    </>
  );
}

export function InterviewReview(props: Props) {
  return props.record.submission ? <SubmittedResult {...props} /> : <AgreeResult {...props} />;
}
