"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { lengthGuide, type Option, type QuestionChoice } from "@/lib/interviews/question-choice";
import { cn } from "@/lib/utils";
import type { BankArea, Level, WrittenQuestion } from "@/types/interview.types";
import { draftOf, EMPTY_QUESTION, QuestionFields, questionProblem, writtenFrom, type QuestionDraft } from "./question-fields";

const KINDS = [
  { kind: "competency", title: "Competencies" },
  { kind: "value", title: "Values" },
] as const;
const LEVELS = [1, 2, 3] as const;
const touch = "min-h-11 sm:min-h-9";

/** Areas, then a level for each competency, then the questions. */
export function QuestionPicker({ choice, minutes, saved }: { choice: QuestionChoice; minutes: number; /** The questions they've saved, which they can delete. */ saved: readonly WrittenQuestion[] }) {
  const guide = lengthGuide(choice.count, minutes);
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="font-semibold">What to look for</legend>
        <div className="mt-2 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {KINDS.map(({ kind, title }) => {
            const areas = choice.allAreas.filter((area) => area.kind === kind);
            return areas.length > 0 ? (
              <div key={kind}>
                <p className="text-muted-foreground">{title}</p>
                <ul className="mt-1">
                  {areas.map((area) => (
                    <li key={area.id}>
                      <label className={cn("flex items-center gap-3 break-words", touch)}>
                        <Checkbox checked={choice.areas.some(({ id }) => id === area.id)} onCheckedChange={(on) => choice.chooseArea(area.id, on === true)} />
                        {area.title}
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null;
          })}
        </div>
      </fieldset>
      {choice.areas.map((area) => <AreaQuestions key={area.id} area={area} choice={choice} saved={saved} />)}
      {choice.count > 0 ? (
        <p role="status" className={guide.tooMany ? "rounded-md border border-warning/45 bg-warning/10 p-3" : "text-muted-foreground"}>
          {guide.text}{guide.tooMany ? " Choose fewer, or make the interviews longer." : ""}
        </p>
      ) : null}
    </div>
  );
}

function AreaQuestions({ area, choice, saved }: { area: BankArea & { level: Level | null }; choice: QuestionChoice; saved: readonly WrittenQuestion[] }) {
  const writing = choice.writing[area.id] ?? null;
  const setWriting = (question: string | null) => choice.setWriting(area.id, question);
  const id = useId();
  const ready = area.kind === "value" || area.level !== null;
  const options = ready ? choice.optionsFor(area) : [];
  return (
    <section aria-labelledby={id} className="space-y-3 border-t border-border pt-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h4 id={id} className="break-words text-base font-semibold">{area.title}</h4>
        {area.kind === "competency" ? (
          <RadioGroup aria-label={`Level for ${area.title}`} value={area.level ? String(area.level) : ""} onValueChange={(value) => choice.setLevel(area.id, Number(value) as Level)} className="flex flex-wrap gap-2">
            {LEVELS.map((level) => (
              <label key={level} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-3", touch, area.level === level ? "border-primary bg-primary/10 font-medium" : "border-border hover:bg-muted/40")}>
                <RadioGroupItem value={String(level)} />Level {level}
              </label>
            ))}
          </RadioGroup>
        ) : null}
      </div>
      {!ready ? <p className="text-muted-foreground">Choose a level to see the questions.</p> : null}
      {ready && options.length === 0 ? <p className="text-muted-foreground">CTRL has no questions for this yet. Write your own below.</p> : null}
      {options.length > 0 ? (
        <ul aria-label={`Questions for ${area.title}`} className="divide-y divide-border rounded-md border border-border">
          {options.map((option) => (
            <li key={option.id} className="p-3">
              {writing === option.id ? (
                <OwnQuestion
                  start={draftOf(option)}
                  onSave={(draft) => {
                    choice.write({ id: option.id, areaId: area.id, ...writtenFrom(draft) });
                    setWriting(null);
                  }}
                  onCancel={() => setWriting(null)}
                />
              ) : (
                <QuestionOption option={option} choice={choice} canDelete={saved.some((one) => one.id === option.id)} onEdit={() => setWriting(option.id)} />
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {writing === "new" ? (
        <div className="rounded-md border border-primary/40 bg-primary/5 p-4">
          <OwnQuestion
            start={EMPTY_QUESTION}
            onSave={(draft) => {
              choice.write({ id: crypto.randomUUID(), areaId: area.id, ...writtenFrom(draft) });
              setWriting(null);
            }}
            onCancel={() => setWriting(null)}
          />
        </div>
      ) : ready ? (
        <Button type="button" variant="ghost" className={touch} aria-label={`Write your own question for ${area.title}`} onClick={() => setWriting("new")}>
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />Write your own question
        </Button>
      ) : null}
    </section>
  );
}

function QuestionOption({ option, choice, canDelete, onEdit }: { option: Option; choice: QuestionChoice; canDelete: boolean; onEdit: () => void }) {
  const [deleting, setDeleting] = useState<"asking" | "busy" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { id, text, from, positive, negative } = option;
  const remove = async () => {
    setDeleting("busy");
    try {
      await interviewRequest(`/hiring-manager/own-interview-questions/${id}`, { method: "DELETE" });
      choice.forget(id);
    } catch (problem) {
      setError(messageFrom(problem));
      setDeleting(null);
    }
  };
  return (
    <>
      <label className="flex min-h-8 cursor-pointer items-start gap-3">
        <Checkbox className="mt-1" checked={choice.isPicked(id)} onCheckedChange={(on) => choice.pick(id, on === true)} />
        <span className="min-w-0 break-words leading-6">{text}</span>
      </label>
      <div className="ml-7">
        {positive.length + negative.length > 0 ? (
          <details className="text-muted-foreground">
            <summary className="cursor-pointer py-1">Signs to look for ({positive.length + negative.length})</summary>
            {([["Strong", positive], ["Weak", negative]] as const).map(([label, signs]) =>
              signs.length > 0 ? (
                <div key={label} className="mt-1">
                  <p className="font-medium">{label}</p>
                  <ul className="list-disc pl-5">{signs.map((sign, index) => <li key={index}>{sign}</li>)}</ul>
                </div>
              ) : null,
            )}
          </details>
        ) : null}
        {from === "own" && deleting === null ? (
          <div className="flex flex-wrap items-center gap-x-1">
            <span className="mr-2 text-muted-foreground">Your own</span>
            <Button type="button" variant="ghost" className={touch} aria-label={`Change "${text}"`} onClick={onEdit}>Change</Button>
            {canDelete ? <Button type="button" variant="ghost" className={touch} aria-label={`Delete "${text}"`} onClick={() => setDeleting("asking")}>Delete</Button> : null}
          </div>
        ) : null}
        {deleting ? (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p>Delete this from your saved questions? Other campaigns that ask it keep it.</p>
            <Button type="button" variant="destructive" className={touch} disabled={deleting === "busy"} onClick={() => void remove()}>Delete it</Button>
            <Button type="button" variant="ghost" className={touch} disabled={deleting === "busy"} onClick={() => setDeleting(null)}>Keep it</Button>
          </div>
        ) : null}
        {error ? <p role="alert" className="text-destructive">{error}</p> : null}
      </div>
    </>
  );
}

function OwnQuestion({ start, onSave, onCancel }: { start: QuestionDraft; onSave: (draft: QuestionDraft) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(start);
  const [error, setError] = useState<string | null>(null);
  return (
    <div role="group" aria-label="Your own question" className="space-y-4">
      <p>
        Ask what someone did, said or would do. Don&apos;t ask about age, health or disability, pregnancy or children, marriage, religion or belief, race or nationality, sex, sexual orientation or gender
        reassignment, or anything else the job doesn&apos;t need.
      </p>
      <QuestionFields draft={draft} onChange={setDraft} />
      {error ? <p role="alert" className="text-destructive">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className={touch}
          onClick={() => {
            const problem = questionProblem(draft);
            setError(problem);
            if (!problem) onSave(draft);
          }}
        >
          Use this question
        </Button>
        <Button type="button" variant="ghost" className={touch} onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}
