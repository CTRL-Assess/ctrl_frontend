import type { FrameworkArea, QuestionSet } from "@/types/interview.types";

/** One area as it's typed: each question and sign is a line of text. */
export type AreaDraft = {
  /** Only to tell the cards apart on screen. */
  key: number;
  title: string;
  kind: FrameworkArea["kind"];
  questions: string;
  positive: string;
  negative: string;
};

const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

export const newArea = (key: number): AreaDraft => ({ key, title: "", kind: "competency", questions: "", positive: "", negative: "" });

export function draftFrom(set: QuestionSet | undefined): AreaDraft[] {
  if (!set) return [newArea(0)];
  const texts = (items: { text: string }[]) => items.map(({ text }) => text).join("\n");
  return set.areas.map(({ id, title, kind, positive, negative }, key) => ({
    key,
    title,
    kind,
    questions: texts(set.questions.filter(({ areaId }) => areaId === id)),
    positive: texts(positive),
    negative: texts(negative),
  }));
}

/** Every version is kept whole, so ids only have to be different within it. */
export function questionSetFrom(drafts: AreaDraft[], maxScore: number): QuestionSet {
  const areas = drafts.map((draft, index): FrameworkArea => {
    const id = `area-${index + 1}`;
    const signs = (kind: string, text: string) => lines(text).map((line, at) => ({ id: `${id}-${kind}-${at + 1}`, text: line }));
    return { id, kind: draft.kind, title: draft.title.trim(), positive: signs("strong", draft.positive), negative: signs("weak", draft.negative) };
  });
  const questions = drafts
    .flatMap((draft, index) => lines(draft.questions).map((text) => ({ areaId: areas[index].id, text })))
    .map((question, index) => ({ id: `question-${index + 1}`, ...question }));
  return { areas, questions, maxScore };
}

/** What has to change before these can be published. The limits are the backend's. */
export function problemWith({ areas, questions }: QuestionSet): string | null {
  if (areas.length === 0) return "Add at least one competency or value.";
  if (areas.length > 20) return "There can be up to 20 competencies and values.";
  if (questions.length > 30) return "There can be up to 30 questions.";
  for (const [index, { id, title, positive, negative }] of areas.entries()) {
    const name = title ? `"${title}"` : `Number ${index + 1}`;
    if (!title) return `${name} needs a name.`;
    if (title.length > 200) return `${name} has a name that's too long.`;
    if (!questions.some(({ areaId }) => areaId === id)) return `${name} needs a question.`;
    if (positive.length === 0) return `${name} needs at least one sign of a strong answer.`;
    if (Math.max(positive.length, negative.length) > 20) return `${name} can have up to 20 signs of each kind.`;
  }
  const texts = [...questions, ...areas.flatMap(({ positive, negative }) => [...positive, ...negative])];
  return texts.some(({ text }) => text.length > 4_000) ? "One of the lines is too long." : null;
}
