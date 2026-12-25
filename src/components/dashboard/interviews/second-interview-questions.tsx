"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useQuestionChoice } from "@/lib/interviews/question-choice";
import type { CampaignQuestions, ChosenQuestions, ManagerInterview, QuestionSet } from "@/types/interview.types";
import { QuestionList, useCampaignQuestions } from "./campaign-interview-questions";
import { QuestionPicker } from "./question-picker";
import { useInterviewChange } from "./use-interview-change";

/** Null for the campaign's questions, or "unfinished" until they've chosen. */
export type SecondQuestions = ChosenQuestions | null | "unfinished";

/** Someone who has been interviewed can be asked something else next time. */
export function SecondInterviewQuestions({
  campaignId,
  candidateName,
  start,
  onChange,
}: {
  campaignId: string;
  candidateName: string;
  /** Their own questions, if they have some already. */
  start: QuestionSet | null;
  onChange: (questions: SecondQuestions) => void;
}) {
  const [different, setDifferent] = useState(start !== null);
  const id = useId();
  return (
    <div className="space-y-4">
      <div>
        <p id={id} className="font-semibold">Questions</p>
        <RadioGroup
          aria-labelledby={id}
          value={different ? "different" : "same"}
          onValueChange={(value) => {
            setDifferent(value === "different");
            onChange(value === "different" ? "unfinished" : null);
          }}
          className="mt-2 gap-1"
        >
          <label className="flex min-h-11 items-center gap-3 sm:min-h-9"><RadioGroupItem value="same" />The campaign&apos;s questions, as before</label>
          <label className="flex min-h-11 items-center gap-3 sm:min-h-9"><RadioGroupItem value="different" />Different ones, only for {candidateName}</label>
        </RadioGroup>
      </div>
      {different ? <Loaded campaignId={campaignId} start={start} onChange={onChange} /> : null}
    </div>
  );
}

function Loaded({ campaignId, start, onChange }: { campaignId: string; start: QuestionSet | null; onChange: (questions: SecondQuestions) => void }) {
  const { data, error, load } = useCampaignQuestions(campaignId);
  if (data) return <Choice data={data} start={start ?? data.set} onChange={onChange} />;
  return error ? (
    <div className="space-y-2">
      <p role="alert" className="text-destructive">{error}</p>
      <Button type="button" variant="outline" className="h-11" onClick={() => void load()}>Try again</Button>
    </div>
  ) : (
    <p className="text-muted-foreground">Loading the questions…</p>
  );
}

function Choice({ data, start, onChange }: { data: CampaignQuestions; start: QuestionSet | null; onChange: (questions: SecondQuestions) => void }) {
  const choice = useQuestionChoice(data, start);
  const answer = choice.problem ? null : JSON.stringify(choice.chosen);
  useEffect(() => {
    onChange(answer ? (JSON.parse(answer) as ChosenQuestions) : "unfinished");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when what's chosen changes
  }, [answer]);
  return (
    <div className="space-y-4 rounded-md border border-border bg-card p-4">
      <QuestionPicker choice={choice} minutes={data.minutes} saved={data.own} />
      {choice.problem ? <p className="text-muted-foreground">{choice.problem}</p> : null}
    </div>
  );
}

/** What a candidate's interview asks. A second one can change until it starts. */
export function InterviewQuestions({ interview, second, assignmentId, name, onChange }: { interview: ManagerInterview; second: boolean; assignmentId: string; name: string; onChange: () => void }) {
  const { questions, status, startedAt, campaign } = interview;
  const [editing, setEditing] = useState(false);
  const own = questions?.candidateOnly ? questions : null;
  const [chosen, setChosen] = useState<SecondQuestions>("unfinished");
  const { busy, error, change } = useInterviewChange(assignmentId, onChange);
  if (!questions) return null;
  const canChange = second && !startedAt && (status === "to_book" || status === "booked");
  return editing ? (
    <div className="space-y-4 rounded-md border border-border bg-muted/30 p-4">
      <SecondInterviewQuestions campaignId={campaign.id} candidateName={name} start={own} onChange={setChosen} />
      {error ? <p role="alert" className="text-destructive">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="min-h-11 sm:min-h-9"
          disabled={busy || chosen === "unfinished"}
          onClick={() => void change(`/${interview.id}/questions`, { method: "PUT", body: { chosen } }).then((worked) => worked && setEditing(false))}
        >
          {busy ? "Saving…" : "Save the questions"}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11 sm:min-h-9" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button>
      </div>
    </div>
  ) : (
    <details>
      <summary className="cursor-pointer font-medium text-primary">
        {own ? `Questions only for ${name}` : "The campaign's questions"} ({questions.questions.length})
      </summary>
      <div className="mt-3 space-y-4 rounded-md border border-border p-4">
        <QuestionList set={questions} />
        {canChange ? <Button type="button" variant="outline" className="min-h-11 sm:min-h-9" onClick={() => { setChosen(own ? "unfinished" : null); setEditing(true); }}>Ask different questions</Button> : null}
      </div>
    </details>
  );
}
