"use client";

import { AssessorViews, PastVersions, ScoreList } from "@/components/assessor/interview-review";
import { answerFor, nameOf, outcomeOf, unusualResult } from "@/lib/interviews/form";
import { interviewWhen, latestResult, OUTCOME_LABEL } from "@/lib/interviews/progress";
import type { InterviewForm, ManagerInterview, QuestionSet } from "@/types/interview.types";

const list = new Intl.ListFormat("en-GB");

/** What was seen and written for each question. */
function Answers({ questions: { questions, areas }, form }: { questions: QuestionSet; form: InterviewForm }) {
  return (
    <ol className="mt-3 divide-y divide-border rounded-lg border border-border bg-card">
      {questions.map(({ id, areaId, text }, index) => {
        const { ticks, noEvidence, notes } = answerFor(form, id);
        const area = areas.find((one) => one.id === areaId);
        const seen = [
          ["Positive", area?.positive ?? []],
          ["Negative", area?.negative ?? []],
        ] as const;
        return (
          <li key={id} className="space-y-2 p-3.5">
            <p className="font-medium">Q{index + 1}. {text}</p>
            {seen.map(([label, indicators]) => {
              const ticked = indicators.filter((indicator) => ticks.includes(indicator.id));
              return ticked.length > 0 ? (
                <div key={label}>
                  <p className="text-muted-foreground">{label}</p>
                  <ul className="list-disc space-y-0.5 pl-5">{ticked.map((indicator) => <li key={indicator.id}>{indicator.text}</li>)}</ul>
                </div>
              ) : null;
            })}
            {noEvidence ? <p>No evidence seen</p> : null}
            {notes.trim() ? <p className="whitespace-pre-wrap break-words text-muted-foreground">{notes}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}

/** The result the assessors handed in, for the hiring manager to decide with. */
export function InterviewOutcome({ interview }: { interview: ManagerInterview }) {
  const result = latestResult(interview);
  const { questions } = interview;
  if (!result || !questions) return null;
  const { form, submission, views } = result;
  const correcting = interview.status === "correcting";
  const { status, waitingFor } = outcomeOf({ ...interview, form, views });
  const unusual = unusualResult(questions, form);
  const waiting = list.format(waitingFor.map((id) => nameOf(interview, id)));
  return (
    <div className="space-y-5">
      <div>
        {correcting ? (
          <p className="mb-3 rounded-md border border-warning/45 bg-warning/10 p-3">
            <strong>{nameOf(interview, interview.corrections.at(-1)!.by)} is correcting this result.</strong> This is the original.
          </p>
        ) : null}
        <p className="text-lg font-semibold">
          {status === "not_agreed" ? OUTCOME_LABEL.not_agreed : OUTCOME_LABEL[form.result!]}
        </p>
        {unusual ? <p className="mt-2 rounded-md border border-warning/45 bg-warning/10 p-3">{unusual} Their reason is below.</p> : null}
        <p className="mt-1 whitespace-pre-wrap break-words">{form.resultReason}</p>
        <p className="mt-2 text-muted-foreground">
          Handed in by {nameOf(interview, submission.by)}, {interviewWhen(submission.at)}.
          {!correcting && waitingFor.length > 0 && !interview.decidedAt ? ` ${waiting} hasn't answered yet. You can decide without them.` : ""}
        </p>
      </div>
      <div>
        <h4 className="mb-2 font-semibold">What each assessor said</h4>
        <AssessorViews record={interview} views={views} />
      </div>
      <div>
        <h4 className="mb-2 font-semibold">Scores out of {questions.maxScore}</h4>
        <ScoreList questions={questions} scores={form.scores} />
      </div>
      <details>
        <summary className="cursor-pointer font-medium text-primary">What they wrote for each question</summary>
        <Answers questions={questions} form={form} />
      </details>
      {correcting ? null : <PastVersions record={interview} questions={questions} />}
    </div>
  );
}
