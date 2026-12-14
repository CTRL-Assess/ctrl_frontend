"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Clock3, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssessmentPreparationJourney } from "../shared/assessment-preparation-journey";
import { ExplorationPreview } from "../shared/exploration-preview";
import { TrackedAssessmentShell } from "../shared/tracked-assessment-shell";
import type { LaunchEnvelope } from "../types";

type Incident = {
  id: string;
  label: string;
  title: string;
  description: string;
  timeOfIncident: string;
};
type Question = { id: string; number: number; difficulty: string; incidents: Incident[] };
type Practice = { title: string; instructions: string; questions: Question[] };
type Content = { questions: Question[] };
type RankingResponse = {
  order: string[];
  confirmed: boolean;
  timeTakenSeconds: number;
  timerStartedAt?: number;
};
type State = { responses: Record<string, RankingResponse>; practiceIndex: number };

function createState(questions: Question[]): State {
  return {
    practiceIndex: 0,
    responses: Object.fromEntries(questions.map((question) => [
      question.id,
      { order: question.incidents.map((incident) => incident.id), confirmed: false, timeTakenSeconds: 0 },
    ])),
  };
}

function RankingWorkspace({
  question,
  response,
  onChange,
  practice = false,
  questionTotal,
}: {
  question: Question;
  response: RankingResponse;
  onChange: (response: RankingResponse) => void;
  practice?: boolean;
  questionTotal?: number;
}) {
  const [startedAt] = useState(() => response.timerStartedAt ?? Date.now());
  const incidentById = new Map(question.incidents.map((incident) => [incident.id, incident]));
  const elapsedSeconds = () => Math.max(0, Math.floor((Date.now() - startedAt) / 1_000));

  useEffect(() => {
    if (response.timerStartedAt) return;
    onChange({ ...response, timerStartedAt: startedAt });
    // Persist dwell start once so resume reports honest timeTakenSeconds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= response.order.length) return;
    const order = [...response.order];
    [order[index], order[nextIndex]] = [order[nextIndex], order[index]];
    onChange({ order, confirmed: false, timeTakenSeconds: elapsedSeconds(), timerStartedAt: startedAt });
  };

  return (
    <section className="border border-border bg-card" aria-labelledby={`${question.id}-title`}>
      <div className="flex flex-col gap-1 border-b border-border px-5 py-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {practice ? (
            <p className="text-sm text-muted-foreground">Practice question</p>
          ) : null}
          <h1 id={`${question.id}-title`} className="text-xl font-semibold">
            Rank the six incidents
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">1 = highest priority, 6 = lowest</p>
      </div>

      <ol className="divide-y divide-border" aria-label="Incident ranking">
        {response.order.map((incidentId, index) => {
          const incident = incidentById.get(incidentId);
          if (!incident) return null;
          return (
            <li key={incident.id} className="grid gap-3 p-4 sm:grid-cols-[48px_minmax(0,1fr)_96px] sm:items-center">
              <div className="flex items-center gap-2 sm:block">
                <span className="grid h-11 w-11 place-items-center border border-primary bg-primary/10 text-lg font-semibold tabular-nums text-primary" aria-label={`Priority ${index + 1}`}>
                  {index + 1}
                </span>
                <GripVertical className="h-4 w-4 text-muted-foreground sm:hidden" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="font-semibold text-foreground">{incident.title}</h2>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> {incident.timeOfIncident}
                  </span>
                </div>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{incident.description}</p>
              </div>
              <div className="flex gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-11 w-11 rounded-sm"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={`Move ${incident.title} higher`}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-11 w-11 rounded-sm"
                  disabled={index === response.order.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`Move ${incident.title} lower`}
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>

      {practice ? (
        <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-muted-foreground">
            Check the full order, then confirm it.
          </p>
          <Button
            type="button"
            variant={response.confirmed ? "outline" : "default"}
            className="min-h-11 shrink-0 rounded-sm"
            onClick={() =>
              onChange({
                ...response,
                confirmed: true,
                timeTakenSeconds: elapsedSeconds(),
                timerStartedAt: startedAt,
              })
            }
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            {response.confirmed ? "Order confirmed" : "Confirm this order"}
          </Button>
        </div>
      ) : (
        <p className="border-t border-border px-5 py-3 text-xs leading-5 text-muted-foreground">
          Your order is confirmed when you continue. Check it first: you can't come back to this question.
        </p>
      )}
    </section>
  );
}

function PracticeWorkspace({ practice, state, setState }: { practice: Practice; state: State; setState: (state: State) => void }) {
  const question = practice.questions[state.practiceIndex];
  const response = state.responses[question.id];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 border border-border bg-card" aria-label="Practice questions">
        {practice.questions.map((item, index) => {
          const confirmed = state.responses[item.id].confirmed;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={state.practiceIndex === index}
              className={`flex min-h-12 items-center justify-center gap-2 border-r border-border px-3 text-sm font-medium last:border-r-0 ${state.practiceIndex === index ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted/40"}`}
              onClick={() => setState({ ...state, practiceIndex: index })}
            >
              {confirmed ? <Check className="h-4 w-4 text-primary" aria-hidden="true" /> : null}
              Practice {index + 1}
            </button>
          );
        })}
      </div>
      <RankingWorkspace
        key={question.id}
        practice
        question={question}
        response={response}
        questionTotal={practice.questions.length}
        onChange={(next) => setState({ ...state, responses: { ...state.responses, [question.id]: next } })}
      />
    </div>
  );
}

function PrioritisationStages({
  stageIndex,
  state,
  setState,
  content,
  questionCount,
}: {
  stageIndex: number;
  state: State;
  setState: (state: State) => void;
  content: Content;
  questionCount: number;
}) {
  if (stageIndex === 0) {
    return (
      <section className="border border-border bg-card p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Monitoring active</p>
        <h1 className="mt-2 text-2xl font-semibold">{questionCount} ranking decisions</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">
          Each question contains six incidents. Put every incident into a unique position from 1 to 6, then confirm the order. Work through all questions within the overall assessment time.
        </p>
      </section>
    );
  }
  if (stageIndex >= 1 && stageIndex <= questionCount) {
    const question = content.questions[stageIndex - 1];
    return (
      <RankingWorkspace
        key={question.id}
        question={question}
        questionTotal={questionCount}
        response={state.responses[question.id]}
        onChange={(next) => setState({ ...state, responses: { ...state.responses, [question.id]: next } })}
      />
    );
  }
  const confirmed = Object.values(state.responses).filter((response) => response.confirmed).length;
  return (
    <section className="border border-border bg-card p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Final review</p>
      <h1 className="mt-2 text-2xl font-semibold">Submit your rankings</h1>
      <div className="mt-5 flex items-center gap-4 border-y border-border py-4">
        <span className="grid h-10 w-10 place-items-center bg-primary/10 text-primary"><Check className="h-5 w-5" aria-hidden="true" /></span>
        <div>
          <p className="font-semibold tabular-nums">{confirmed} of {questionCount} {questionCount === 1 ? "question" : "questions"} confirmed</p>
          <p className="text-sm text-muted-foreground">Your score is not shown after submission.</p>
        </div>
      </div>
    </section>
  );
}

function Assessed({ launch }: { launch: LaunchEnvelope<Content> }) {
  const questionCount = launch.content.questions.length;
  return (
    <TrackedAssessmentShell<Content, State>
      launch={launch}
      presentation="redesign"
      title="Prioritisation Judgement Assessment"
      restartNoun="question order"
      initialState={(content) => createState(content.questions)}
      // Continuing is the confirmation, so the order is stamped here rather
      // than with a second button inside the question.
      beforeAdvance={(stage, state) => {
        if (stage < 1 || stage > questionCount) return state;
        const question = launch.content.questions[stage - 1];
        const response = state.responses[question.id];
        if (!response || response.confirmed) return state;
        const startedAt = response.timerStartedAt ?? Date.now();
        return {
          ...state,
          responses: {
            ...state.responses,
            [question.id]: {
              ...response,
              confirmed: true,
              timeTakenSeconds: Math.max(1, Math.floor((Date.now() - startedAt) / 1_000)),
            },
          },
        };
      }}
      validateStage={(stage, state) => {
        if (stage >= 1 && stage <= questionCount) {
          const question = launch.content.questions[stage - 1];
          if (!state.responses[question.id]?.confirmed) return "Confirm the complete ranking before continuing.";
        }
        return null;
      }}
      buildSubmission={(state) => ({
        questions: launch.content.questions.map((question) => ({
          questionId: question.id,
          submittedOrder: state.responses[question.id].order,
          timeTakenSeconds: Math.max(1, state.responses[question.id].timeTakenSeconds || 1),
        })),
      })}
      continueLabel={(stage) =>
        stage === 0
          ? "Start question 1"
          : stage < questionCount
            ? "Confirm order and continue"
            : "Confirm order and review"
      }
      renderStage={({ stageIndex, state, setState }, content) => (
        <PrioritisationStages
          stageIndex={stageIndex}
          state={state}
          setState={setState}
          content={content}
          questionCount={questionCount}
        />
      )}
    />
  );
}

export function PrioritisationModulePage({ candidateSessionDocumentId, slug }: { candidateSessionDocumentId: string; slug: string }) {
  const createPracticeState = useCallback((practice: Practice) => createState(practice.questions), []);
  return (
    <AssessmentPreparationJourney<Practice, State, Content>
      candidateSessionDocumentId={candidateSessionDocumentId}
      slug={slug}
      createPracticeState={createPracticeState}
      isPracticeComplete={(state) => Object.values(state.responses).every((response) => response.confirmed)}
      renderExploration={(practice) => <ExplorationPreview title={practice.title} description={practice.instructions} sections={[
        { title: "Incidents to order", items: practice.questions[0]?.incidents.map((incident) => `${incident.title}: ${incident.description}`) ?? [] },
        { title: "Ranking controls", items: ["Read each incident before deciding its position.", "Use Higher and Lower in practice to change the order.", "The practice ranking is separate from the assessed task."] },
      ]} />}
      renderPractice={(practice, state, setState) => <PracticeWorkspace practice={practice} state={state} setState={setState} />}
      renderAssessment={(launch) => <Assessed launch={launch} />}
    />
  );
}
