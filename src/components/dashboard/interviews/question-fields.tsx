"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LIMITS, toLines } from "@/lib/interviews/question-bank";
import type { WrittenQuestion } from "@/types/interview.types";

/** A question as it's typed, with each sign on its own line. */
export type QuestionDraft = { text: string; positive: string; negative: string };

export const EMPTY_QUESTION: QuestionDraft = { text: "", positive: "", negative: "" };

export const draftOf = ({ text, positive, negative }: Omit<WrittenQuestion, "id" | "areaId">): QuestionDraft => ({
  text,
  positive: positive.join("\n"),
  negative: negative.join("\n"),
});

export const writtenFrom = ({ text, positive, negative }: QuestionDraft) => ({
  text: text.trim(),
  positive: toLines(positive),
  negative: toLines(negative),
});

/** What stops it being saved, if anything does. */
export function questionProblem(draft: QuestionDraft): string | null {
  const { text, positive, negative } = writtenFrom(draft);
  if (!text) return "Write the question first.";
  if (Math.max(positive.length, negative.length) > LIMITS.signs) return `There can be up to ${LIMITS.signs} signs of each kind.`;
  if ([...positive, ...negative].some((sign) => sign.length > LIMITS.sign)) return "One of the signs is too long.";
  return null;
}

const SIGNS = [
  { field: "positive", label: "Signs of a strong answer (optional)" },
  { field: "negative", label: "Signs of a weak answer (optional)" },
] as const;

export function QuestionFields({ draft, onChange }: { draft: QuestionDraft; onChange: (draft: QuestionDraft) => void }) {
  const id = useId();
  return (
    <div className="space-y-4">
      <div className="ctrl-field space-y-1.5">
        <Label htmlFor={`${id}-text`}>Question</Label>
        <Textarea id={`${id}-text`} placeholder=" " maxLength={LIMITS.question} value={draft.text} onChange={(event) => onChange({ ...draft, text: event.target.value })} className="min-h-[72px] bg-card text-sm leading-6" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {SIGNS.map(({ field, label }) => (
          <div key={field} className="space-y-1.5">
            <Label htmlFor={`${id}-${field}`}>{label}</Label>
            <Textarea
              id={`${id}-${field}`}
              aria-describedby={`${id}-help`}
              value={draft[field]}
              onChange={(event) => onChange({ ...draft, [field]: event.target.value })}
              className="min-h-24 bg-card text-sm leading-6"
            />
          </div>
        ))}
      </div>
      <p id={`${id}-help`} className="text-sm text-muted-foreground">One sign per line. Assessors tick the ones they see, or write notes if there are none.</p>
    </div>
  );
}
