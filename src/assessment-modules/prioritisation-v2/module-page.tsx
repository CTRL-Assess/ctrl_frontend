"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Check, Clock3, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssessmentPreparationJourney } from "../shared/assessment-preparation-journey";
import { PracticeChecklist } from "../shared/practice-checklist";
import { WorkspaceTour } from "../shared/workspace-tour";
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

/**
 * One colour per incident, fixed to the incident (A–F), never to its rank, so
 * cards are easy to tell apart without hinting at priority. No red, amber or
 * green, which read as urgency. The letter chip carries the same identity for
 * anyone who can't tell the colours apart.
 */
const INCIDENT_HUES = [
  // chip: lightness of the letter chip, dark enough for white text (≥ 4.5:1).
  { hue: 205, saturation: 80, chip: 36 },
  { hue: 268, saturation: 60, chip: 36 },
  { hue: 178, saturation: 65, chip: 26 },
  { hue: 325, saturation: 65, chip: 36 },
  { hue: 32, saturation: 45, chip: 36 },
  { hue: 222, saturation: 22, chip: 36 },
] as const;

function incidentColour(index: number): CSSProperties {
  const { hue, saturation, chip } = INCIDENT_HUES[index % INCIDENT_HUES.length];
  return {
    "--incident-stripe": `hsl(${hue} ${saturation}% 50%)`,
    "--incident-chip": `hsl(${hue} ${saturation}% ${chip}%)`,
    "--incident-tint": `hsl(${hue} ${saturation}% 50% / 0.07)`,
  } as CSSProperties;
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

  const colourIndex = new Map(question.incidents.map((incident, index) => [incident.id, index]));
  // Drag: the card follows the pointer and the others slide aside; the
  // order itself changes once, on drop. Positions are measured relative to
  // the list, so scrolling during a drag is handled.
  const [drag, setDrag] = useState<{ id: string; from: number; to: number; dy: number; lift: number } | null>(null);
  const dragRef = useRef<{
    id: string;
    from: number;
    pointerId: number;
    startY: number;
    active: boolean;
    slots: { top: number; height: number }[];
    lift: number;
    lastClientY: number;
  } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const listRef = useRef<HTMLOListElement>(null);

  // Only the order changes, exactly as the old Higher/Lower buttons did.
  const moveTo = (incidentId: string, to: number) => {
    const from = response.order.indexOf(incidentId);
    if (from < 0 || to < 0 || to >= response.order.length || to === from) return;
    const order = [...response.order];
    order.splice(from, 1);
    order.splice(to, 0, incidentId);
    onChange({ order, confirmed: false, timeTakenSeconds: elapsedSeconds(), timerStartedAt: startedAt });
    setAnnouncement(`${incidentById.get(incidentId)?.title ?? "Incident"} moved to position ${to + 1} of ${order.length}.`);
  };

  const listTop = () => listRef.current?.getBoundingClientRect().top ?? 0;

  const startDrag = (event: PointerEvent<HTMLLIElement>, incidentId: string) => {
    if (event.button !== 0 || !listRef.current) return;
    event.preventDefault();
    const top = listTop();
    const cards = [...listRef.current.querySelectorAll<HTMLElement>("[data-incident-card]")];
    const slots = cards.map((card) => {
      const rect = card.getBoundingClientRect();
      return { top: rect.top - top, height: rect.height };
    });
    const from = response.order.indexOf(incidentId);
    const gap = slots.length > 1 ? slots[1].top - (slots[0].top + slots[0].height) : 0;
    dragRef.current = {
      id: incidentId,
      from,
      pointerId: event.pointerId,
      startY: event.clientY - top,
      active: false,
      slots,
      lift: slots[from].height + gap,
      lastClientY: event.clientY,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Capture is a nicety: moves are still tracked on the card itself.
    }
  };

  const targetFor = (from: number, dy: number, slots: { top: number; height: number }[]) => {
    const centre = slots[from].top + slots[from].height / 2 + dy;
    let to = from;
    for (let index = from + 1; index < slots.length; index += 1) {
      if (centre > slots[index].top + slots[index].height / 2) to = index;
    }
    for (let index = from - 1; index >= 0; index -= 1) {
      if (centre < slots[index].top + slots[index].height / 2) to = index;
    }
    return to;
  };

  const updateDrag = (clientY: number) => {
    const current = dragRef.current;
    if (!current) return;
    current.lastClientY = clientY;
    const dy = clientY - listTop() - current.startY;
    // A few pixels of movement before it counts as a drag, so a plain click
    // never moves anything.
    if (!current.active && Math.abs(dy) < 4) return;
    current.active = true;
    setDrag({ id: current.id, from: current.from, to: targetFor(current.from, dy, current.slots), dy, lift: current.lift });
  };

  const finishDrag = (commit: boolean) => {
    const current = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!current?.active || !commit) return;
    const dy = current.lastClientY - listTop() - current.startY;
    moveTo(current.id, targetFor(current.from, dy, current.slots));
  };

  // Scroll the page while a card is held near the top or bottom edge.
  useEffect(() => {
    if (!drag) return;
    let frame = 0;
    const scroller = (() => {
      let node: HTMLElement | null = listRef.current?.parentElement ?? null;
      while (node) {
        const style = getComputedStyle(node);
        if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) return node;
        node = node.parentElement;
      }
      return null;
    })();
    const tick = () => {
      const current = dragRef.current;
      if (current) {
        const edge = 72;
        const y = current.lastClientY;
        const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
        const viewBottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight;
        const step = y < viewTop + edge ? -12 : y > viewBottom - edge ? 12 : 0;
        if (step) {
          if (scroller) scroller.scrollBy(0, step);
          else window.scrollBy(0, step);
          updateDrag(y);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const cancel = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") finishDrag(false);
    };
    window.addEventListener("keydown", cancel);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", cancel);
    };
    // Only restart when a drag starts or ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag === null]);

  const offsetFor = (index: number) => {
    if (!drag) return 0;
    if (index === drag.from) return drag.dy;
    if (drag.from < drag.to && index > drag.from && index <= drag.to) return -drag.lift;
    if (drag.to < drag.from && index >= drag.to && index < drag.from) return drag.lift;
    return 0;
  };

  const handleKey = (event: KeyboardEvent<HTMLButtonElement>, incidentId: string, index: number) => {
    const to =
      event.key === "ArrowUp" ? index - 1
        : event.key === "ArrowDown" ? index + 1
          : event.key === "Home" ? 0
            : event.key === "End" ? response.order.length - 1
              : null;
    if (to === null) return;
    event.preventDefault();
    moveTo(incidentId, to);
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
        <p className="text-sm text-muted-foreground">Drag the cards into order. 1 is the highest priority and 6 is the lowest</p>
      </div>

      <p id={`${question.id}-drag-help`} className="sr-only">
        Drag an incident card to reorder it. With a keyboard, focus an incident&apos;s move handle and use the up and down arrow keys.
      </p>
      <ol
        ref={listRef}
        className={`space-y-2 p-3 sm:p-4 ${drag ? "cursor-grabbing select-none" : ""}`}
        aria-label="Incident ranking"
      >
        {response.order.map((incidentId, index) => {
          const incident = incidentById.get(incidentId);
          if (!incident) return null;
          const dragging = drag?.id === incident.id;
          const offset = offsetFor(index);
          // While dragging, the dragged card shows the rank it will take.
          const shownRank = drag && dragging ? drag.to + 1 : drag ? index + 1 + (drag.from < drag.to && index > drag.from && index <= drag.to ? -1 : drag.to < drag.from && index >= drag.to && index < drag.from ? 1 : 0) : index + 1;
          return (
            <li
              key={incident.id}
              data-incident-card=""
              data-tour={index === 0 ? "card" : undefined}
              style={{
                ...incidentColour(colourIndex.get(incident.id) ?? index),
                transform: offset ? `translateY(${offset}px)${dragging ? " scale(1.015)" : ""}` : undefined,
              }}
              className={`grid touch-none select-none grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-3 rounded-md border border-l-[6px] border-border border-l-[color:var(--incident-stripe)] bg-[color:var(--incident-tint)] p-3 sm:p-4 ${dragging ? "relative z-10 cursor-grabbing shadow-xl ring-2 ring-primary" : drag ? "transition-transform duration-150 ease-out motion-reduce:transition-none" : "cursor-grab hover:shadow-sm"}`}
              onPointerDown={(event) => startDrag(event, incident.id)}
              onPointerMove={(event) => {
                if (dragRef.current?.pointerId === event.pointerId) updateDrag(event.clientY);
              }}
              onPointerUp={() => finishDrag(true)}
              onPointerCancel={() => finishDrag(false)}
            >
              <span data-tour={index === 0 ? "rank" : undefined} className="grid h-11 w-11 place-items-center rounded-sm border border-primary bg-card text-lg font-semibold tabular-nums text-primary" aria-label={`Priority ${shownRank}`}>
                {shownRank}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span
                    className="grid h-6 min-w-6 place-items-center rounded-sm bg-[color:var(--incident-chip)] px-1.5 text-xs font-bold text-white"
                    aria-label={`Incident ${incident.label}`}
                  >
                    {incident.label}
                  </span>
                  <h2 className="font-semibold text-foreground">{incident.title}</h2>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> {incident.timeOfIncident}
                  </span>
                </div>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{incident.description}</p>
              </div>
              <button
                type="button"
                data-tour={index === 0 ? "handle" : undefined}
                className="grid h-11 w-11 cursor-grab place-items-center rounded-sm border border-border bg-card text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                aria-label={`Move ${incident.title}, position ${index + 1} of ${response.order.length}`}
                aria-describedby={`${question.id}-drag-help`}
                onKeyDown={(event) => handleKey(event, incident.id, index)}
              >
                <GripVertical className="h-5 w-5" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="assertive">{announcement}</p>

      {practice ? (
        <div data-tour="confirm" className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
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
          Check your order before you continue. You can&apos;t come back to this question.
        </p>
      )}
    </section>
  );
}

/** Explore: the real ranking list with a guided tour. Moves live only here. */
function PrioritisationExploration({ practice }: { practice: Practice }) {
  const question = practice.questions[0];
  const [response, setResponse] = useState<RankingResponse | null>(() =>
    question ? createState([question]).responses[question.id] : null,
  );
  if (!question || !response) return <p className="text-sm text-muted-foreground">The walkthrough isn&apos;t available.</p>;
  return (
    <WorkspaceTour
      title="Get to know the ranking screen"
      description="Go through the tips and try moving the cards. None of this counts."
      steps={[
        { target: "card", title: "Read each incident", text: "Every question has six incident cards. Each one shows what was reported and when. The colours and letters are only there to help you tell them apart. They don't tell you anything about priority." },
        { target: "rank", title: "Rank 1 is the top priority", text: "The number on the left is the card's rank. 1 is the highest priority and 6 is the lowest." },
        { target: "card", title: "Drag to reorder", text: "Press on a card and drag it up or down. The other cards move out of the way, and the order changes when you let go. Press Escape while you're dragging to cancel. Try it now." },
        { target: "handle", title: "Or use the keyboard", text: "Focus a card's handle with Tab, then use the up and down arrow keys. Home and End jump to the top and bottom." },
        { target: "confirm", title: "Confirm your order", text: "In practice, you confirm each order. In the assessed section, your order is saved when you continue and you can't go back to a question." },
      ]}
    >
      <RankingWorkspace practice question={question} response={response} onChange={setResponse} />
    </WorkspaceTour>
  );
}

function PracticeWorkspace({ practice, state, setState }: { practice: Practice; state: State; setState: (state: State) => void }) {
  const question = practice.questions[state.practiceIndex];
  const response = state.responses[question.id];
  const initialOrder = (item: Question) => item.incidents.map((incident) => incident.id).join("|");
  const moved = practice.questions.some((item) => state.responses[item.id].order.join("|") !== initialOrder(item));
  const confirmedCount = practice.questions.filter((item) => state.responses[item.id].confirmed).length;
  return (
    <div className="space-y-3">
      <PracticeChecklist
        items={[
          { label: "Drag a card to a new position", done: moved },
          { label: "Confirm an order", done: confirmedCount > 0 },
          { label: `Try all ${practice.questions.length} practice questions`, done: confirmedCount === practice.questions.length },
        ]}
      />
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
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">This section is monitored</p>
        <h1 className="mt-2 text-2xl font-semibold">{questionCount} ranking decisions</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">
          Each question has six incidents. Rank them from 1 to 6, using each number once, then
          confirm the order. The time limit covers all the questions.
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
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Before you submit</p>
      <h1 className="mt-2 text-2xl font-semibold">Submit your rankings</h1>
      <div className="mt-5 flex items-center gap-4 border-y border-border py-4">
        <span className="grid h-10 w-10 place-items-center bg-primary/10 text-primary"><Check className="h-5 w-5" aria-hidden="true" /></span>
        <div>
          <p className="font-semibold tabular-nums">{confirmed} of {questionCount} {questionCount === 1 ? "question" : "questions"} confirmed</p>
          <p className="text-sm text-muted-foreground">You won&apos;t see your score after you submit.</p>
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
          if (!state.responses[question.id]?.confirmed) return "Confirm your order before you continue.";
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
      renderExploration={(practice) => <PrioritisationExploration practice={practice} />}
      renderPractice={(practice, state, setState) => <PracticeWorkspace practice={practice} state={state} setState={setState} />}
      renderAssessment={(launch) => <Assessed launch={launch} />}
    />
  );
}
