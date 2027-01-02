"use client";

import { CircleMinus, CirclePlus } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import {
  answerFor,
  hasSigns,
  MAX_SCORE,
  NOTES_LIMIT,
  REASON_LIMIT,
  scoreFor,
  withNoEvidence,
  withNotes,
  withScore,
  withTick,
} from "@/lib/interviews/form";
import { cn } from "@/lib/utils";
import type { InterviewForm, QuestionSet } from "@/types/interview.types";

/** Read-only fields stay easy to read, because the others are following along. */
const readable = "disabled:cursor-default disabled:opacity-100";
const tick = cn("mt-0.5 h-5 w-5 rounded border-input", readable);

/** One question: what was seen, the notes, and the score for its competency. */
export function QuestionForm({
  question,
  area,
  number,
  form,
  locked,
  edit,
}: {
  question: QuestionSet["questions"][number];
  area: QuestionSet["areas"][number];
  number: number;
  form: InterviewForm;
  /** Someone else is typing, or it's been submitted. */
  locked: boolean;
  edit: (change: (form: InterviewForm) => InterviewForm) => void;
}) {
  const answer = answerFor(form, question.id);
  const { score, reason } = scoreFor(form, area.id);

  return (
    <div className="space-y-7">
      <div>
        <p className="text-[0.9375rem] text-muted-foreground">
          {area.kind === "value" ? "Value" : "Competency"}: <span className="font-semibold text-foreground">{area.title}{area.level ? `, level ${area.level}` : ""}</span>
        </p>
        <h2 className="mt-1 text-pretty text-[1.375rem] font-semibold leading-snug tracking-[-0.01em]">Q{number}. {question.text}</h2>
      </div>

      {hasSigns(question) ? (
        <div>
          <div className="grid gap-x-8 gap-y-5 xl:grid-cols-2">
            {([
              { key: "positive", title: "Positive indicators", icon: CirclePlus, tone: "text-success", items: question.positive },
              { key: "negative", title: "Negative indicators", icon: CircleMinus, tone: "text-destructive", items: question.negative },
            ] as const).filter(({ items }) => items.length > 0).map(({ key, title, icon: Icon, tone, items }) => (
              <fieldset key={key} className="min-w-0">
                <legend className="sr-only">{title}</legend>
                <p aria-hidden="true" className="mb-1 flex items-center gap-1.5 font-semibold"><Icon className={cn("h-4 w-4", tone)} />{title}</p>
                <ul>
                  {items.map((indicator) => (
                    <li key={indicator.id}>
                      <label className={cn("-mx-2 flex min-h-10 items-start gap-3 rounded-lg px-2 py-2 text-[0.9375rem] leading-6", !locked && "cursor-pointer hover:bg-muted")}>
                        <Checkbox
                          checked={answer.ticks.includes(indicator.id)}
                          disabled={locked}
                          onCheckedChange={(checked) => edit((current) => withTick(current, question.id, indicator.id, checked === true))}
                          className={cn(tick, key === "negative" && "data-[state=checked]:border-destructive data-[state=checked]:bg-destructive data-[state=checked]:text-destructive-foreground")}
                        />
                        <span className="min-w-0 break-words">{indicator.text}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            ))}
          </div>
          <label className={cn("mt-3 flex min-h-11 items-center gap-3 border-t border-border pt-3 text-[0.9375rem]", answer.ticks.length > 0 && "text-muted-foreground", !locked && answer.ticks.length === 0 && "cursor-pointer")}>
            <Checkbox
              checked={answer.noEvidence}
              disabled={locked || answer.ticks.length > 0}
              onCheckedChange={(checked) => edit((current) => withNoEvidence(current, question.id, checked === true))}
              className={cn("h-5 w-5 rounded border-input", answer.ticks.length === 0 && readable)}
            />
            <span>No evidence seen</span>
          </label>
        </div>
      ) : null}

      <div>
        <div className="ctrl-field">
          <label htmlFor={`notes-${question.id}`}>Notes</label>
          <Textarea
            id={`notes-${question.id}`}
            placeholder=" "
            value={answer.notes}
            readOnly={locked}
            maxLength={NOTES_LIMIT}
            aria-describedby={hasSigns(question) ? undefined : `notes-${question.id}-why`}
            onChange={(event) => edit((current) => withNotes(current, question.id, event.target.value))}
            className="min-h-[8.5rem] resize-y"
          />
        </div>
        {hasSigns(question) ? null : <p id={`notes-${question.id}-why`} className="mt-1.5 text-[0.9375rem] text-muted-foreground">Needed, because there&apos;s nothing to tick for this question.</p>}
      </div>

      <div className="border-t border-border pt-6">
        <p id={`score-${area.id}`} className="text-[1.0625rem] font-semibold leading-snug">Score for “{area.title}”</p>
        <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">1 is the weakest and {MAX_SCORE} the strongest.</p>
        <RadioGroup
          aria-labelledby={`score-${area.id}`}
          value={score === null ? "" : String(score)}
          disabled={locked}
          onValueChange={(value) => edit((current) => withScore(current, area.id, { score: Number(value) }))}
          className="mt-3 flex flex-wrap gap-2"
        >
          {Array.from({ length: MAX_SCORE }, (_, index) => index + 1).map((value) => (
            <label
              key={value}
              className={cn(
                "flex min-h-11 min-w-[3.75rem] flex-1 items-center justify-center gap-2 rounded-lg border px-3 font-semibold tabular-nums transition-colors duration-150",
                score === value ? "border-primary bg-primary/10" : "border-input",
                !locked && "cursor-pointer hover:bg-muted",
              )}
            >
              <RadioGroupItem value={String(value)} className={readable} />{value}
            </label>
          ))}
        </RadioGroup>
        <div className="ctrl-field mt-3">
          <label htmlFor={`reason-${area.id}`}>Reason for the score</label>
          <Textarea
            id={`reason-${area.id}`}
            placeholder=" "
            value={reason}
            readOnly={locked}
            maxLength={REASON_LIMIT}
            onChange={(event) => edit((current) => withScore(current, area.id, { reason: event.target.value }))}
            className="min-h-[4.5rem] resize-y"
          />
        </div>
      </div>
    </div>
  );
}
