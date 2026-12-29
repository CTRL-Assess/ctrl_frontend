import { useMemo, useState } from "react";
import type { BankArea, CampaignQuestions, ChosenQuestions, Level, QuestionSet, WrittenQuestion } from "@/types/interview.types";

/** The most one interview can have, and roughly how long each takes. */
export const MOST_QUESTIONS = 30;
const MINUTES_EACH = 5;

export type Option = WrittenQuestion & { from: "ctrl" | "own"; level: Level | null };

const texts = (signs: { text: string }[]) => signs.map(({ text }) => text);
const optionsIn = ({ areas, questions }: QuestionSet): Option[] =>
  questions.map(({ positive, negative, ...question }) => ({
    ...question,
    level: areas.find(({ id }) => id === question.areaId)?.level ?? null,
    positive: texts(positive),
    negative: texts(negative),
  }));

/** Adds the ones that aren't there yet, so what's there keeps its wording. */
const withMore = <T extends { id: string }>(first: readonly T[], more: readonly T[]) => [
  ...first,
  ...more.filter(({ id }) => !first.some((one) => one.id === id)),
];

/** Whether it's a lot to get through, as a rough guide. */
export function lengthGuide(count: number, minutes: number) {
  const about = count * MINUTES_EACH;
  return { text: `${count} question${count === 1 ? "" : "s"}. At about ${MINUTES_EACH} minutes each, that's ${about} minutes of a ${minutes}-minute interview.`, tooMany: about > minutes };
}

/** What another campaign can use of a set. CTRL may have changed or taken out some of it since. */
export function usableQuestions(set: QuestionSet, bank: CampaignQuestions["bank"]) {
  const all = optionsIn(set);
  const keep = all.filter(
    ({ areaId, from, id, level }) =>
      bank?.areas.some((area) => area.id === areaId) &&
      (from === "own" || bank.questions.some((question) => question.id === id && question.level === level)),
  );
  const areas = set.areas.filter(({ id }) => keep.some(({ areaId }) => areaId === id));
  const chosen: ChosenQuestions = {
    areas: areas.map(({ id, level }) => ({ id, level })),
    questions: areas.flatMap(({ id: area }) =>
      keep
        .filter(({ areaId }) => areaId === area)
        .map(({ from, id, areaId, text, positive, negative }) => (from === "ctrl" ? { from, id } : { from, id, areaId, text, positive, negative })),
    ),
  };
  return { chosen, left: all.length - keep.length };
}

/** Choosing areas, a level for each competency, then questions. */
export function useQuestionChoice(data: Pick<CampaignQuestions, "bank" | "own">, start: QuestionSet | null) {
  const fromStart = useMemo(() => (start ? optionsIn(start) : []), [start]);
  const allAreas = useMemo<BankArea[]>(() => withMore(data.bank?.areas ?? [], start?.areas ?? []).map((area) => start?.areas.find(({ id }) => id === area.id) ?? area), [data.bank, start]);
  const ctrl = useMemo<Option[]>(
    () => withMore(fromStart.filter(({ from }) => from === "ctrl"), (data.bank?.questions ?? []).map((question) => ({ ...question, from: "ctrl" as const }))),
    [data.bank, fromStart],
  );
  const [own, setOwn] = useState<Option[]>(() =>
    withMore(fromStart.filter(({ from }) => from === "own"), data.own.map((question) => ({ ...question, from: "own" as const, level: null }))),
  );
  const [areaIds, setAreaIds] = useState(() => start?.areas.map(({ id }) => id) ?? []);
  const [levels, setLevels] = useState<Record<string, Level | null>>(() => Object.fromEntries((start?.areas ?? []).map(({ id, level }) => [id, level])));
  /** For each area, the question that's being written: one of their own, or "new". */
  const [writing, setWriting] = useState<Record<string, string | null>>({});
  const [picked, setPicked] = useState(() => fromStart.map(({ id }) => id));

  // In CTRL's order, whichever was ticked first.
  const areas = allAreas.filter(({ id }) => areaIds.includes(id)).map((area) => ({ ...area, level: area.kind === "value" ? null : (levels[area.id] ?? null) }));
  const optionsFor = ({ id, level }: { id: string; level: Level | null }) => [
    ...ctrl.filter((question) => question.areaId === id && question.level === level),
    ...own.filter(({ areaId }) => areaId === id),
  ];
  const chosenFor = (area: { id: string; level: Level | null }) => optionsFor(area).filter(({ id }) => picked.includes(id));

  const questions = areas.flatMap(chosenFor);
  const chosen: ChosenQuestions = {
    areas: areas.map(({ id, level }) => ({ id, level })),
    questions: questions.map(({ from, id, areaId, text, positive, negative }) =>
      from === "ctrl" ? { from, id } : { from, id, areaId, text, positive, negative },
    ),
  };

  const unsure = areas.find(({ kind, level }) => kind === "competency" && level === null);
  const unfinished = areas.find(({ id }) => writing[id]);
  const unasked = areas.find((area) => chosenFor(area).length === 0);
  const problem =
    areas.length === 0
      ? "Choose at least one competency or value."
      : unsure
        ? `Choose a level for "${unsure.title}".`
        : unfinished
          ? `Use or cancel the question you're writing for "${unfinished.title}".`
          : unasked
            ? `Choose at least one question for "${unasked.title}".`
            : questions.length > MOST_QUESTIONS
              ? `There can be up to ${MOST_QUESTIONS} questions.`
              : null;

  return {
    allAreas,
    areas,
    chosen,
    count: questions.length,
    problem,
    optionsFor,
    isPicked: (id: string) => picked.includes(id),
    pick: (id: string, on: boolean) => setPicked((all) => (on ? [...all, id] : all.filter((one) => one !== id))),
    chooseArea: (id: string, on: boolean) => {
      setAreaIds((all) => (on ? [...all, id] : all.filter((one) => one !== id)));
      setWriting((all) => ({ ...all, [id]: null }));
    },
    writing,
    setWriting: (areaId: string, id: string | null) => setWriting((all) => ({ ...all, [areaId]: id })),
    setLevel: (id: string, level: Level) => setLevels((all) => ({ ...all, [id]: level })),
    /** Adds or changes one of their own, and chooses it. */
    write: (question: WrittenQuestion) => {
      const option: Option = { ...question, from: "own", level: null };
      setOwn((all) => (all.some(({ id }) => id === option.id) ? all.map((one) => (one.id === option.id ? option : one)) : [...all, option]));
      setPicked((all) => (all.includes(option.id) ? all : [...all, option.id]));
    },
    forget: (id: string) => {
      setOwn((all) => all.filter((one) => one.id !== id));
      setPicked((all) => all.filter((one) => one !== id));
    },
    /** Starts again from another set. Gives back how many CTRL has since taken out. */
    copy: (set: QuestionSet): number => {
      const theirs = optionsIn(set);
      const usable = set.areas.filter(({ id }) => allAreas.some((area) => area.id === id));
      const keep = theirs.filter(
        (one) => usable.some(({ id }) => id === one.areaId) && (one.from === "own" || ctrl.some(({ id, level }) => id === one.id && level === one.level)),
      );
      setOwn((all) => withMore(all, keep.filter(({ from }) => from === "own")));
      setAreaIds(usable.map(({ id }) => id));
      setLevels(Object.fromEntries(usable.map(({ id, level }) => [id, level])));
      setPicked(keep.map(({ id }) => id));
      setWriting({});
      return theirs.length - keep.length;
    },
  };
}

export type QuestionChoice = ReturnType<typeof useQuestionChoice>;
