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
    <div className="space-y-4">
      <div className="rounded-lg border border-primary/25 bg-primary/5 p-4">
        <p className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-sm bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground">{area.kind === "value" ? "Value" : "Competency"}</span>
          <span className="font-semibold">{area.title}{area.level ? `, level ${area.level}` : ""}</span>
        </p>
        <h2 className="mt-2 text-lg font-semibold leading-snug">Q{number}. {question.text}</h2>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        {([
          { key: "positive", title: "Positive indicators", icon: CirclePlus, tone: "text-success", items: question.positive },
          { key: "negative", title: "Negative indicators", icon: CircleMinus, tone: "text-destructive", items: question.negative },
        ] as const).filter(({ items }) => items.length > 0).map(({ key, title, icon: Icon, tone, items }) => (
          <fieldset key={key} className="rounded-lg border border-border bg-card p-3">
            <legend className="sr-only">{title}</legend>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Icon className={cn("h-4 w-4", tone)} aria-hidden="true" />{title}</p>
            <ul className="space-y-1.5">
              {items.map((indicator) => (
                <li key={indicator.id}>
                  <label className={cn("flex items-start gap-2.5 rounded-md p-1.5 text-sm leading-5", !locked && "cursor-pointer hover:bg-muted/40")}>
                    <Checkbox
                      checked={answer.ticks.includes(indicator.id)}
                      disabled={locked}
                      onCheckedChange={(checked) => edit((current) => withTick(current, question.id, indicator.id, checked === true))}
                      className={cn("mt-0.5", readable, key === "negative" && "border-destructive data-[state=checked]:bg-destructive data-[state=checked]:text-destructive-foreground")}
                    />
                    <span>{indicator.text}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
      </div>

      {hasSigns(question) ? <label className={cn("flex items-center gap-2.5 rounded-lg border border-border bg-card px-4 py-3 text-sm", answer.ticks.length > 0 && "text-muted-foreground")}>
        <Checkbox
          checked={answer.noEvidence}
          disabled={locked || answer.ticks.length > 0}
          onCheckedChange={(checked) => edit((current) => withNoEvidence(current, question.id, checked === true))}
          className={cn(answer.ticks.length === 0 && readable)}
        />
        <span>No evidence seen</span>
      </label> : null}

      <div>
        <label htmlFor={`notes-${question.id}`} className="text-sm font-semibold">Notes{hasSigns(question) ? "" : " (needed, because there's nothing to tick for this question)"}</label>
        <Textarea
          id={`notes-${question.id}`}
          value={answer.notes}
          readOnly={locked}
          maxLength={NOTES_LIMIT}
          onChange={(event) => edit((current) => withNotes(current, question.id, event.target.value))}
          className="mt-1.5 min-h-[140px] text-sm leading-6"
        />
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <p id={`score-${area.id}`} className="text-sm font-semibold">Score for “{area.title}”</p>
        <p className="mt-0.5 text-xs text-muted-foreground">1 is the weakest and {MAX_SCORE} the strongest.</p>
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
                "flex min-h-10 items-center gap-2 rounded-md border px-3.5 text-sm font-medium tabular-nums",
                score === value ? "border-primary bg-primary/10" : "border-border",
                !locked && "cursor-pointer hover:bg-muted/40",
              )}
            >
              <RadioGroupItem value={String(value)} className={readable} />{value}
            </label>
          ))}
        </RadioGroup>
        <label htmlFor={`reason-${area.id}`} className="mt-3 block text-sm font-medium">Reason for the score</label>
        <Textarea
          id={`reason-${area.id}`}
          value={reason}
          readOnly={locked}
          maxLength={REASON_LIMIT}
          onChange={(event) => edit((current) => withScore(current, area.id, { reason: event.target.value }))}
          className="mt-1.5 min-h-[72px] text-sm leading-6"
        />
      </div>
    </div>
  );
}
