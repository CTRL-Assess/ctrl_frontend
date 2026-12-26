"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, CircleHelp, ThumbsDown, ThumbsUp } from "lucide-react";
import { AssessmentPreparationJourney } from "../shared/assessment-preparation-journey";
import { PracticeChecklist } from "../shared/practice-checklist";
import { WorkspaceTour } from "../shared/workspace-tour";
import { TrackedAssessmentShell } from "../shared/tracked-assessment-shell";
import type { LaunchEnvelope } from "../types";

type Option = { id: string; label: string };
type Scenario = { id: string; number: number; title: string; stem: string; options: Option[] };
type Practice = Omit<Scenario, "number">;
type Content = { scenarios: Scenario[] };
type Response = {
  bestOptionId: string;
  worstOptionId: string;
  elapsedSeconds: number;
  enteredAt?: number;
};
type State = { responses: Record<string, Response> };

function responseState(scenarios: Array<Pick<Scenario, "id">>): State {
  return {
    responses: Object.fromEntries(
      scenarios.map((scenario) => [
        scenario.id,
        { bestOptionId: "", worstOptionId: "", elapsedSeconds: 0 },
      ]),
    ),
  };
}

/**
 * One colour and letter per response, fixed to the response (never to the
 * candidate's choice or to correctness), so the cards are easy to tell apart.
 * No red, amber or green. The chip lightness keeps white letters ≥ 4.5:1.
 */
const RESPONSE_HUES = [
  { hue: 205, saturation: 80, chip: 36 },
  { hue: 268, saturation: 60, chip: 36 },
  { hue: 178, saturation: 65, chip: 26 },
  { hue: 325, saturation: 65, chip: 36 },
  { hue: 32, saturation: 45, chip: 36 },
  { hue: 222, saturation: 22, chip: 36 },
] as const;

function responseColour(index: number): CSSProperties {
  const { hue, saturation, chip } = RESPONSE_HUES[index % RESPONSE_HUES.length];
  return {
    "--response-stripe": `hsl(${hue} ${saturation}% 50%)`,
    "--response-chip": `hsl(${hue} ${saturation}% ${chip}%)`,
    "--response-tint": `hsl(${hue} ${saturation}% 50% / 0.07)`,
  } as CSSProperties;
}

const responseLetter = (index: number) => String.fromCharCode(65 + index);

function LetterChip({ index, className = "" }: { index: number; className?: string }) {
  return (
    <span
      style={responseColour(index)}
      className={`grid h-7 min-w-7 shrink-0 place-items-center rounded-sm bg-[color:var(--response-chip)] px-1.5 text-sm font-bold text-white ${className}`}
      aria-hidden="true"
    >
      {responseLetter(index)}
    </span>
  );
}

function BestWorstWorkspace({
  scenario,
  response,
  onChange,
  practice = false,
  scenarioTotal,
}: {
  scenario: Scenario | Practice;
  response: Response;
  onChange: (response: Response) => void;
  practice?: boolean;
  scenarioTotal?: number;
}) {
  const enteredAt = useRef(response.enteredAt ?? Date.now());

  useEffect(() => {
    if (response.enteredAt) {
      enteredAt.current = response.enteredAt;
      return;
    }
    onChange({ ...response, enteredAt: enteredAt.current });
    // Persist entry time once for dwell measurement across resume.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (kind: "bestOptionId" | "worstOptionId", optionId: string) => {
    const other = kind === "bestOptionId" ? "worstOptionId" : "bestOptionId";
    const elapsedSeconds = Math.max(
      1,
      Math.floor((Date.now() - enteredAt.current) / 1_000),
    );
    onChange({
      ...response,
      [kind]: optionId,
      elapsedSeconds,
      enteredAt: enteredAt.current,
      ...(response[other] === optionId ? { [other]: "" } : {}),
    });
  };

  return (
    <section className="border border-border bg-card" aria-labelledby={`${scenario.id}-title`}>
      <div className="border-b border-border px-5 py-5 sm:px-6">
        {practice ? <p className="text-sm text-muted-foreground">Practice, not scored</p> : null}
        <h1 id={`${scenario.id}-title`} className="text-xl font-semibold">{scenario.title}</h1>
        <p data-tour="situation" className="mt-3 max-w-[70ch] text-base leading-7 text-foreground">{scenario.stem}</p>
        <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-muted-foreground">
          <CircleHelp className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
          Pick the most effective and the least effective response. One response can't be both.
        </p>
      </div>

      <div data-tour="summary" className="grid gap-2 border-b border-border px-5 py-3 text-sm sm:grid-cols-2 sm:px-6" aria-live="polite">
        {(["bestOptionId", "worstOptionId"] as const).map((kind) => {
          const chosen = scenario.options.findIndex((option) => option.id === response[kind]);
          const Icon = kind === "bestOptionId" ? ThumbsUp : ThumbsDown;
          return (
            <p key={kind} className="flex items-center gap-2">
              <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="text-muted-foreground">{kind === "bestOptionId" ? "Most effective:" : "Least effective:"}</span>
              {chosen >= 0 ? (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <LetterChip index={chosen} className="h-6 min-w-6 text-xs" />
                  Response {responseLetter(chosen)}
                </span>
              ) : (
                <span className="font-medium text-muted-foreground">not chosen yet</span>
              )}
            </p>
          );
        })}
      </div>

      <fieldset>
        <legend className="sr-only">Choose the most and least effective responses</legend>
        <ul data-tour="responses" className="space-y-2 p-3 sm:p-4">
          {scenario.options.map((option, index) => {
            const best = response.bestOptionId === option.id;
            const worst = response.worstOptionId === option.id;
            return (
              <li
                key={option.id}
                style={responseColour(index)}
                className={`grid gap-3 rounded-md border border-l-[6px] border-border border-l-[color:var(--response-stripe)] bg-[color:var(--response-tint)] p-3 transition-shadow motion-reduce:transition-none sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-4 ${
                  best || worst ? "shadow-sm ring-2 ring-primary/60" : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <LetterChip index={index} />
                  <p className="text-sm leading-6">
                    <span className="sr-only">Response {responseLetter(index)}: </span>
                    {option.label}
                  </p>
                </div>
                <div data-tour={index === 0 ? "choices" : undefined} className="grid grid-cols-2 gap-2 sm:w-[19rem]">
                  <ChoiceButton
                    name={`${scenario.id}-best`}
                    value={option.id}
                    checked={best}
                    tone="success"
                    label="Most effective"
                    accessibleLabel={`Response ${responseLetter(index)}, ${option.label}: most effective`}
                    onSelect={() => choose("bestOptionId", option.id)}
                  />
                  <ChoiceButton
                    name={`${scenario.id}-worst`}
                    value={option.id}
                    checked={worst}
                    tone="destructive"
                    label="Least effective"
                    accessibleLabel={`Response ${responseLetter(index)}, ${option.label}: least effective`}
                    onSelect={() => choose("worstOptionId", option.id)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </fieldset>
    </section>
  );
}

/** Explore: the real workspace with a guided tour. Its picks live only here. */
function SjaExploration({ practice }: { practice: Practice }) {
  const [response, setResponse] = useState<Response>({ bestOptionId: "", worstOptionId: "", elapsedSeconds: 0 });
  return (
    <WorkspaceTour
      title="Get to know the judgement screen"
      description="Go through the tips and try the buttons. None of this counts."
      steps={[
        { target: "situation", title: "Read the situation", text: "Each question starts with a short workplace situation. Everything you need is in the text. You don't need to know anything about the role." },
        { target: "responses", title: "Compare the responses", text: "There are four responses, each with its own colour and letter. The colours are only there to help you tell them apart. They don't tell you anything about the answer." },
        { target: "choices", title: "Pick most and least effective", text: "Use the thumbs-up button for the most effective response and the thumbs-down button for the least effective. Try it now." },
        { target: "summary", title: "Check your picks", text: "This line shows what you've picked. One response can't be both, so if you pick it for the other side, it moves across." },
        { title: "Then move on", text: "In the assessed section, you'll answer each situation in turn, then check your answers before you submit." },
      ]}
    >
      <BestWorstWorkspace scenario={practice} response={response} onChange={setResponse} practice />
    </WorkspaceTour>
  );
}

/** A radio input drawn as a full-size button, so the target is the whole label. */
function ChoiceButton({
  name,
  value,
  checked,
  tone,
  label,
  accessibleLabel,
  onSelect,
}: {
  name: string;
  value: string;
  checked: boolean;
  tone: "success" | "destructive";
  label: string;
  accessibleLabel: string;
  onSelect: () => void;
}) {
  const selected =
    tone === "success"
      // Fixed darker fills: white text stays ≥ 4.5:1 in every theme.
      ? "border-[hsl(152_65%_28%)] bg-[hsl(152_65%_28%)] text-white"
      : "border-[hsl(0_70%_42%)] bg-[hsl(0_70%_42%)] text-white";
  const Icon = tone === "success" ? ThumbsUp : ThumbsDown;
  return (
    <label
      className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-sm border px-3 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
        checked ? `${selected} font-semibold shadow-sm` : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        aria-label={accessibleLabel}
        className="sr-only"
      />
      <Icon className="h-4 w-4" aria-hidden="true" />
      {label}
    </label>
  );
}

function Assessed({ launch }: { launch: LaunchEnvelope<Content> }) {
  const scenarioCount = launch.content.scenarios.length;
  return (
    <TrackedAssessmentShell<Content, State>
      launch={launch}
      presentation="redesign"
      title="Situational Judgement Assessment"
      restartNoun="scenario order"
      initialState={(content) => responseState(content.scenarios)}
      validateStage={(stage, state) => {
        if (stage >= 1 && stage <= scenarioCount) {
          const scenario = launch.content.scenarios[stage - 1];
          const response = state.responses[scenario.id];
          if (!response?.bestOptionId || !response.worstOptionId) return "Choose the most effective and the least effective response.";
          if (response.bestOptionId === response.worstOptionId) return "You can't choose the same response for both.";
        }
        return null;
      }}
      buildSubmission={(state) => ({
        scenarios: launch.content.scenarios.map((scenario) => {
          const response = state.responses[scenario.id];
          const dwell =
            response.elapsedSeconds ||
            (response.enteredAt
              ? Math.max(1, Math.floor((Date.now() - response.enteredAt) / 1_000))
              : 1);
          return {
            scenarioId: scenario.id,
            bestOptionId: response.bestOptionId,
            worstOptionId: response.worstOptionId,
            elapsedSeconds: dwell,
          };
        }),
      })}
      continueLabel={(stage) =>
        stage === 0
          ? "Start scenario 1"
          : stage < scenarioCount
            ? "Next scenario"
            : "Check your answers"
      }
      renderStage={({ stageIndex, state, setState }, content) => {
        if (stageIndex === 0) {
          return (
            <section className="border border-border bg-card p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">This section is monitored</p>
              <h1 className="mt-2 text-2xl font-semibold">{scenarioCount} judgement {scenarioCount === 1 ? "scenario" : "scenarios"}</h1>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">
                For each situation, choose the response you think is most effective and the one you
                think is least effective. Use the facts you&apos;re given. You don&apos;t need to
                know anything about the role.
              </p>
            </section>
          );
        }
        if (stageIndex >= 1 && stageIndex <= scenarioCount) {
          const scenario = content.scenarios[stageIndex - 1];
          return (
            <BestWorstWorkspace
              scenario={scenario}
              scenarioTotal={scenarioCount}
              response={state.responses[scenario.id]}
              onChange={(next) =>
                setState({ responses: { ...state.responses, [scenario.id]: next } })
              }
            />
          );
        }
        const completed = Object.values(state.responses).filter(
          (response) => response.bestOptionId && response.worstOptionId,
        ).length;
        return (
          <section className="border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Before you submit</p>
            <h1 className="mt-2 text-2xl font-semibold">Submit your decisions</h1>
            <div className="mt-5 flex items-center gap-4 border-y border-border py-4">
              <span className="grid h-10 w-10 place-items-center bg-primary/10 text-primary"><Check className="h-5 w-5" aria-hidden="true" /></span>
              <div>
                <p className="font-semibold tabular-nums">{completed} of {scenarioCount} {scenarioCount === 1 ? "scenario" : "scenarios"} complete</p>
                <p className="text-sm text-muted-foreground">We mark your answers after you submit. You won&apos;t see a result straight away.</p>
              </div>
            </div>
          </section>
        );
      }}
    />
  );
}

export function SituationalJudgementModulePage({ candidateSessionDocumentId, slug }: { candidateSessionDocumentId: string; slug: string }) {
  const createPracticeState = useCallback((practice: Practice) => responseState([practice]), []);
  return (
    <AssessmentPreparationJourney<Practice, State, Content>
      candidateSessionDocumentId={candidateSessionDocumentId}
      slug={slug}
      createPracticeState={createPracticeState}
      isPracticeComplete={(state) => {
        const response = Object.values(state.responses)[0];
        return Boolean(response?.bestOptionId && response?.worstOptionId);
      }}
      renderExploration={(practice) => <SjaExploration practice={practice} />}
      renderPractice={(practice, state, setState) => {
        const response = state.responses[practice.id];
        return (
          <div className="space-y-3">
            <PracticeChecklist
              items={[
                { label: "Choose the most effective response", done: Boolean(response.bestOptionId) },
                { label: "Choose the least effective response", done: Boolean(response.worstOptionId) },
              ]}
            />
            <BestWorstWorkspace
              practice
              scenario={practice}
              response={response}
              onChange={(next) => setState({ responses: { [practice.id]: next } })}
            />
          </div>
        );
      }}
      renderAssessment={(launch) => <Assessed launch={launch} />}
    />
  );
}
