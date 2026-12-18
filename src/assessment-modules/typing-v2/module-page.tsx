"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Clock3, Keyboard, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssessmentPreparationJourney } from "../shared/assessment-preparation-journey";
import { PracticeChecklist } from "../shared/practice-checklist";
import { WorkspaceTour } from "../shared/workspace-tour";
import { TrackedAssessmentShell } from "../shared/tracked-assessment-shell";
import { useDeferredAdvance } from "../shared/use-deferred-advance";
import type { LaunchEnvelope } from "../types";
import { useStageTimer } from "../shared/stage-timer";

type Passage = { id: string; level: "easy" | "intermediate" | "advanced"; number: number; title: string; sourceText: string; durationSeconds?: number };
type TypingEvent = { elapsedMs: number; type: "insert" | "delete"; position: number; character?: string };
type TestState = { typedText: string; events: TypingEvent[]; startedAt: number | null; complete: boolean; armed: boolean };
type State = { tests: Record<string, TestState> };
type Content = { passages: Passage[]; durationSeconds: number; breakSeconds: number };

function emptyTest(armed = true): TestState {
  return { typedText: "", events: [], startedAt: null, complete: false, armed };
}

function createState(passages: Passage[], armed = true): State {
  return { tests: Object.fromEntries(passages.map((passage) => [passage.id, emptyTest(armed)])) };
}

function practiceMetrics(typedText: string, sourceText: string, durationSeconds: number) {
  const correct = [...typedText].filter((character, index) => character === sourceText[index]).length;
  return {
    wpm: Math.round((typedText.length / 5) / Math.max(durationSeconds / 60, 1 / 60)),
    accuracy: typedText.length ? Math.round((correct / typedText.length) * 1_000) / 10 : 0,
  };
}

/** Explore: the real typing workspace, untimed, with a guided tour. Nothing is saved. */
function TypingExploration({ passage }: { passage: Passage }) {
  const [state, setState] = useState<TestState>(() => emptyTest(true));
  return (
    <WorkspaceTour
      title="Get to know the typing workspace"
      description="Step through the tips, and try typing as you go. There's no timer here and nothing is saved."
      steps={[
        { target: "passage", title: "Type over the passage", text: "Click the passage and start typing. Your text goes straight over the words, and the highlighted letter shows where you are. Try it now." },
        { target: "passage", title: "Green and red feedback", text: "Each correct letter turns green with a green underline. A mistake turns the letter red and keeps the word you should have typed. Use Backspace to fix it." },
        { target: "passage", title: "Three lines at a time", text: "Only three lines of the passage show at once, and they move up as you type, so you never need to scroll." },
        { target: "counts", title: "Entered and mismatches", text: "These counters show how many characters you've entered and how many don't match the passage." },
        { target: "progress", title: "Time and progress", text: "In practice and the assessed passages, the clock starts with your first key and each passage lasts 90 seconds. Keep typing until time runs out." },
      ]}
    >
      <TimedTypingWorkspace untimed practice passage={passage} durationSeconds={passage.durationSeconds ?? 90} state={state} onChange={setState} />
    </WorkspaceTour>
  );
}

function typingEventsForChange(previous: string, next: string, elapsedMs: number): TypingEvent[] {
  let prefix = 0;
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < previous.length - prefix
    && suffix < next.length - prefix
    && previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) suffix += 1;
  const deletedCount = previous.length - prefix - suffix;
  const inserted = next.slice(prefix, next.length - suffix);
  const events: TypingEvent[] = [];
  for (let index = 0; index < deletedCount; index += 1) {
    events.push({ elapsedMs, type: "delete", position: prefix + deletedCount - index });
  }
  for (let index = 0; index < inserted.length; index += 64) {
    events.push({ elapsedMs, type: "insert", position: prefix + index, character: inserted.slice(index, index + 64) });
  }
  return events;
}

/** Lines of the passage visible at once in the typing window. */
const VISIBLE_LINES = 3;

function TimedTypingWorkspace({
  passage,
  durationSeconds,
  state,
  onChange,
  onComplete,
  practice = false,
  untimed = false,
}: {
  passage: Passage;
  durationSeconds: number;
  state: TestState;
  onChange: (state: TestState) => void;
  onComplete?: (state: TestState) => void;
  practice?: boolean;
  /** Explore walkthrough: no clock, never completes. */
  untimed?: boolean;
}) {
  const [now, setNow] = useState(Date.now());
  const [caretPosition, setCaretPosition] = useState(state.typedText.length);
  const completedOnce = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const remainingExact = state.startedAt === null || untimed
    ? durationSeconds
    : Math.max(0, durationSeconds - (now - state.startedAt) / 1_000);
  const remaining = Math.ceil(remainingExact);
  const passageProgress = untimed
    ? Math.min(100, (state.typedText.length / Math.max(1, passage.sourceText.length)) * 100)
    : durationSeconds > 0
    ? Math.max(0, Math.min(100, (1 - remainingExact / durationSeconds) * 100))
    : 0;
  // In the assessed section the clock sits in the shell header.
  useStageTimer(
    practice || state.complete
      ? null
      : { seconds: remaining, label: state.startedAt === null ? "Starts with first key" : "Passage time" },
  );
  const incorrectCount = useMemo(() => [...state.typedText].filter((character, index) => character !== passage.sourceText[index]).length, [passage.sourceText, state.typedText]);

  useEffect(() => {
    if (state.startedAt === null || state.complete || untimed) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [state.complete, state.startedAt, untimed]);

  useEffect(() => {
    if (remaining > 0 || state.complete || completedOnce.current) return;
    completedOnce.current = true;
    const completed = { ...state, complete: true };
    onChange(completed);
    onComplete?.(completed);
  }, [onChange, onComplete, remaining, state]);

  useEffect(() => {
    if (!practice && state.armed && !state.complete) textareaRef.current?.focus();
  }, [practice, state.armed, state.complete]);

  useEffect(() => {
    setCaretPosition((position) => Math.min(position, state.typedText.length));
  }, [state.typedText.length]);

  // Only three lines of the passage show at a time: the line before the
  // caret, the caret's line and the next. The window moves a whole line at a
  // time as the caret wraps, and re-measures when the width changes.
  const viewportRef = useRef<HTMLDivElement>(null);
  const passageRef = useRef<HTMLParagraphElement>(null);
  const [windowOffset, setWindowOffset] = useState(0);
  const [layoutWidth, setLayoutWidth] = useState(0);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(() => setLayoutWidth(viewport.clientWidth));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [state.armed]);
  useLayoutEffect(() => {
    const passageElement = passageRef.current;
    if (!passageElement) return;
    const line = Number.parseFloat(getComputedStyle(passageElement).lineHeight) || 32;
    const caret = passageElement.querySelector<HTMLElement>("[data-caret]");
    const totalLines = Math.max(1, Math.round(passageElement.offsetHeight / line));
    const caretLine = caret ? Math.round(caret.offsetTop / line) : totalLines - 1;
    const firstLine = Math.max(0, Math.min(caretLine - 1, totalLines - VISIBLE_LINES));
    setWindowOffset(firstLine * line);
  }, [caretPosition, state.typedText, state.complete, layoutWidth]);

  if (!state.armed) return (
    <section className="border border-border bg-card p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{durationSeconds}-second practice</p>
      <h1 className="mt-2 text-2xl font-semibold">Learn the typing workspace</h1>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">
        Type directly through the passage in one continuous field. The caret marks your position, completed text settles into the foreground and errors are marked inline. Practice results do not affect your assessment.
      </p>
      <Button type="button" className="mt-5 min-h-11 rounded-sm" onClick={() => onChange({ ...state, armed: true })}>
        <Keyboard className="h-4 w-4" aria-hidden="true" /> Start practice
      </Button>
    </section>
  );

  if (state.complete && practice) {
    const metrics = practiceMetrics(state.typedText, passage.sourceText, durationSeconds);
    return (
      <section className="border border-border bg-card p-6 sm:p-8" aria-live="polite">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Practice complete</p>
        <h1 className="mt-2 text-2xl font-semibold">Your practice feedback</h1>
        <dl className="mt-5 grid grid-cols-2 divide-x divide-border border-y border-border py-4">
          <div className="px-4 first:pl-0"><dt className="text-xs text-muted-foreground">Approximate speed</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{metrics.wpm} WPM</dd></div>
          <div className="px-4"><dt className="text-xs text-muted-foreground">Character accuracy</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{metrics.accuracy}%</dd></div>
        </dl>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">Use this feedback to settle into a steady, accurate pace. These figures are not included in your assessed result.</p>
        <Button type="button" variant="outline" className="mt-5 min-h-11 rounded-sm" onClick={() => { completedOnce.current = false; onChange(emptyTest(false)); }}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Repeat practice
        </Button>
      </section>
    );
  }

  return (
    <section className="border border-border bg-card" aria-labelledby={`${passage.id}-title`}>
      <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <h1 id={`${passage.id}-title`} className="text-lg font-semibold">{passage.title}</h1>
          <p className="text-sm capitalize text-muted-foreground">{practice ? "Unscored practice" : `${passage.level} passage`}</p>
        </div>
        {untimed ? (
          <p data-tour="timer" className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">No timer in this walkthrough</p>
        ) : practice ? (
        <div className="text-right" data-tour="timer">
          <p className="text-xs text-muted-foreground">{state.startedAt === null ? "Starts with first key" : "Time remaining"}</p>
          <p className="mt-1 flex items-center justify-end gap-2 font-mono text-xl font-semibold tabular-nums">
            <Clock3 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            {String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}
          </p>
        </div>
        ) : null}
      </div>

      <div className="px-5 pt-4 sm:px-6" data-tour="progress">
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>{untimed ? "Passage covered" : state.startedAt === null ? "Starts with first key" : "Passage progress"}</span>
          <span className="tabular-nums">{Math.round(passageProgress)}%</span>
        </div>
        <div role="progressbar" aria-label="Passage progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(passageProgress)} className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] duration-100 ease-linear motion-reduce:transition-none" style={{ width: `${passageProgress}%` }} />
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <label htmlFor={`${passage.id}-entry`} className="sr-only">Typing response</label>
            <p id={`${passage.id}-instructions`} className="text-sm leading-6 text-muted-foreground">
              Type over the passage. Backspace corrects your latest entry.
            </p>
          </div>
          <div data-tour="counts" className="flex gap-4 text-xs text-muted-foreground" aria-hidden="true">
            <span className="tabular-nums">{state.typedText.length} entered</span>
            <span className="tabular-nums">{incorrectCount} {incorrectCount === 1 ? "mismatch" : "mismatches"}</span>
          </div>
        </div>

        <p id={`${passage.id}-source`} className="sr-only">Target passage: {passage.sourceText}</p>
        <div
          data-tour="passage"
          className="cursor-text border border-border bg-background px-5 py-4 font-mono text-base leading-8 focus-within:border-primary sm:px-6 sm:text-lg sm:leading-9"
          onClick={() => textareaRef.current?.focus()}
        >
          {/* Exactly VISIBLE_LINES lines tall (leading-8 / sm:leading-9). */}
          <div
            ref={viewportRef}
            className="h-24 overflow-hidden sm:h-[108px]"
            onScroll={(event) => {
              // The window moves by transform; keep the browser from scrolling it too.
              event.currentTarget.scrollTop = 0;
            }}
          >
          <div
            className="relative transition-transform duration-150 ease-out motion-reduce:transition-none"
            style={{ transform: `translateY(-${windowOffset}px)` }}
          >
          <p ref={passageRef} className="whitespace-pre-wrap break-words" aria-hidden="true">
            {/* Display only: reads typedText, never writes it. The passage
                always shows the character the candidate should have typed;
                a wrong key turns that character red rather than replacing it. */}
            {[...passage.sourceText].map((character, index) => {
              const typed = state.typedText[index];
              const isCaret = index === caretPosition && !state.complete;
              const status = typed === undefined
                ? "text-muted-foreground"
                : typed === character
                  // Green tint and underline, mirroring the error style in green.
                  ? "rounded-[2px] bg-[hsl(var(--typing-correct)/0.14)] text-[hsl(var(--typing-correct))] underline decoration-[hsl(var(--typing-correct))] decoration-2 underline-offset-[5px]"
                  // Not colour alone: tinted background plus a thick underline,
                  // which also makes a mistyped space visible.
                  : "rounded-[2px] bg-[hsl(var(--typing-error)/0.14)] text-[hsl(var(--typing-error))] underline decoration-[hsl(var(--typing-error))] decoration-2 underline-offset-[5px]";
              const caret = isCaret ? "bg-primary/15 shadow-[inset_2px_0_0_hsl(var(--primary))]" : "";
              return (
                <span
                  key={`${index}-${character}`}
                  data-caret={isCaret ? "" : undefined}
                  data-typed={typed === undefined ? undefined : typed === character ? "correct" : "error"}
                  className={`${status} ${caret}`}
                >
                  {character}
                </span>
              );
            })}
            {caretPosition >= passage.sourceText.length && !state.complete ? (
              <span data-caret="" className="shadow-[inset_2px_0_0_hsl(var(--primary))]" aria-hidden="true">&nbsp;</span>
            ) : null}
          </p>
          <textarea
            ref={textareaRef}
            id={`${passage.id}-entry`}
            className="absolute inset-0 z-10 h-full w-full cursor-text resize-none overflow-hidden bg-transparent p-0 font-mono text-base leading-8 text-transparent caret-transparent outline-none selection:bg-transparent break-words whitespace-pre-wrap sm:text-lg sm:leading-9"
            value={state.typedText}
            disabled={state.complete}
            spellCheck={false}
            aria-describedby={`${passage.id}-instructions ${passage.id}-source`}
            autoCapitalize="off"
            autoCorrect="off"
            onSelect={(event) => setCaretPosition(event.currentTarget.selectionStart)}
            onChange={(event) => {
              const startedAt = state.startedAt ?? Date.now();
              const elapsedMs = Math.max(0, Date.now() - startedAt);
              const typedText = event.currentTarget.value;
              setCaretPosition(event.currentTarget.selectionStart);
              const nextEvents = typingEventsForChange(state.typedText, typedText, elapsedMs);
              onChange({
                ...state,
                startedAt,
                typedText,
                events: [...state.events, ...nextEvents],
              });
            }}
          />
          </div>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">{state.complete ? "Typing passage complete." : ""}</p>
      </div>
    </section>
  );
}

function CountdownBreak({ seconds, nextLabel, onComplete }: { seconds: number; nextLabel: string; onComplete: () => void }) {
  const targetTime = useRef(Date.now() + seconds * 1_000);
  const [remaining, setRemaining] = useState(seconds);
  const completed = useRef(false);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const diff = Math.max(0, Math.ceil((targetTime.current - Date.now()) / 1_000));
      setRemaining(diff);
    }, 250);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (remaining !== 0 || completed.current) return;
    completed.current = true;
    onComplete();
  }, [onComplete, remaining]);
  return (
    <section className="border border-border bg-card p-8 text-center">
      <p className="sr-only" role="status">
        Controlled transition. {nextLabel} opens in {seconds} seconds.
      </p>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Controlled transition</p>
      <p
        className="mt-4 font-mono text-5xl font-semibold tabular-nums"
        aria-label={`${remaining} seconds remaining`}
      >
        {remaining}
      </p>
      <h1 className="mt-4 text-xl font-semibold">{nextLabel} opens automatically</h1>
      <p className="mt-2 text-sm text-muted-foreground">Rest your hands and remain on this assessment page.</p>
    </section>
  );
}

function Assessed({ launch }: { launch: LaunchEnvelope<Content> }) {
  const { passages, durationSeconds, breakSeconds } = launch.content;
  const reviewStage = 6;
  return (
    <TrackedAssessmentShell<Content, State>
      launch={launch}
      presentation="redesign"
      title="Typing Assessment"
      restartNoun="passage set"
      initialState={() => createState(passages)}
      validateStage={(stage, state) => {
        if (stage >= reviewStage) {
          const incomplete = passages.some(
            (passage) => !state.tests[passage.id]?.complete,
          );
          if (incomplete) {
            return "Complete all three typing tests before submitting.";
          }
        }
        return null;
      }}
      canManuallyAdvance={(stage) => stage === 0}
      continueLabel={() => "Focus typing field"}
      buildSubmission={(state) => ({
        tests: passages.map((passage) => ({
          passageId: passage.id,
          typedText: state.tests[passage.id].typedText,
          events: state.tests[passage.id].events,
        })),
      })}
      renderStage={({ stageIndex, state, setState, advance, isSaving }) => (
        <TypingStages
          stageIndex={stageIndex}
          state={state}
          setState={setState}
          advance={advance}
          isSaving={isSaving}
          passages={passages}
          durationSeconds={durationSeconds}
          breakSeconds={breakSeconds}
        />
      )}
    />
  );
}

function TypingStages({
  stageIndex,
  state,
  setState,
  advance,
  isSaving,
  passages,
  durationSeconds,
  breakSeconds,
}: {
  stageIndex: number;
  state: State;
  setState: (state: State) => void;
  advance: (nextState?: State) => Promise<void>;
  isSaving: boolean;
  passages: Passage[];
  durationSeconds: number;
  breakSeconds: number;
}) {
  const deferAdvance = useDeferredAdvance(isSaving, advance);
  if (stageIndex === 0) {
    return (
      <section className="border border-border bg-card p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Monitoring active</p>
        <h1 className="mt-2 text-2xl font-semibold">Three timed typing tests</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">Each test lasts {durationSeconds} seconds and starts with your first keystroke. A {breakSeconds}-second transition follows tests one and two. Continue typing until the test closes automatically.</p>
      </section>
    );
  }
  if (stageIndex === 2 || stageIndex === 4) {
    const nextTest = stageIndex === 2 ? 2 : 3;
    return (
      <CountdownBreak
        seconds={breakSeconds}
        nextLabel={`Typing test ${nextTest}`}
        onComplete={() => deferAdvance()}
      />
    );
  }
  if (stageIndex === 1 || stageIndex === 3 || stageIndex === 5) {
    const passageIndex = stageIndex === 1 ? 0 : stageIndex === 3 ? 1 : 2;
    const passage = passages[passageIndex];
    return (
      <TimedTypingWorkspace
        passage={passage}
        durationSeconds={durationSeconds}
        state={state.tests[passage.id]}
        onChange={(next) => setState({ tests: { ...state.tests, [passage.id]: next } })}
        onComplete={(next) => {
          deferAdvance({ tests: { ...state.tests, [passage.id]: next } });
        }}
      />
    );
  }
  return (
    <section className="border border-border bg-card p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Final review</p>
      <h1 className="mt-2 text-2xl font-semibold">Submit typing performance</h1>
      <div className="mt-5 grid gap-px bg-border sm:grid-cols-3">
        {passages.map((passage, index) => (
          <div key={passage.id} className="bg-card p-4">
            <p className="text-xs text-muted-foreground">Test {index + 1}</p>
            <p className="mt-1 flex items-center gap-2 font-semibold">
              <Check className="h-4 w-4 text-primary" aria-hidden="true" />{" "}
              {state.tests[passage.id]?.complete ? "Complete" : "Incomplete"}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Speed, accuracy and stability are calculated after submission. No immediate score is shown.</p>
    </section>
  );
}

export function TypingModulePage({ candidateSessionDocumentId, slug }: { candidateSessionDocumentId: string; slug: string }) {
  const createPracticeState = useCallback((practice: Passage) => createState([practice], false), []);
  return (
    <AssessmentPreparationJourney<Passage, State, Content>
      candidateSessionDocumentId={candidateSessionDocumentId}
      slug={slug}
      createPracticeState={createPracticeState}
      isPracticeComplete={(state) => Object.values(state.tests)[0]?.complete ?? false}
      renderExploration={(practice) => <TypingExploration passage={practice} />}
      renderPractice={(practice, state, setState) => {
        const test = state.tests[practice.id];
        return (
          <div className="space-y-3">
            <PracticeChecklist
              items={[
                { label: "Start typing: the clock starts with your first key", done: test.startedAt !== null },
                { label: "Fix a mistake with Backspace", done: test.events.some((event) => event.type === "delete") },
                { label: "Keep going until the time runs out", done: test.complete },
              ]}
            />
            <TimedTypingWorkspace
              practice
              passage={practice}
              durationSeconds={practice.durationSeconds ?? 90}
              state={test}
              onChange={(next) => setState({ tests: { [practice.id]: next } })}
            />
          </div>
        );
      }}
      renderAssessment={(launch) => <Assessed launch={launch} />}
    />
  );
}
