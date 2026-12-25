import type { BankArea, BankQuestion, QuestionBank } from "@/types/interview.types";

/** One sign on each line, without any bullets that were pasted in. */
export const toLines = (text: string) => text.split(/\r?\n/).map((line) => line.trim().replace(/^(?:•|[-–*]\s)\s*/, "")).filter(Boolean);

/** Never used again, so an old campaign's question can't be mistaken for it. */
export const newReference = (start: "Q" | "area") => `${start}-${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;

/** The most the backend takes. */
export const LIMITS = { areas: 40, bank: 1_000, title: 200, question: 1_000, signs: 20, sign: 500 };

export const sameText = (one: string, other: string) => one.trim().toLowerCase() === other.trim().toLowerCase();

const sameQuestion = (one: BankQuestion, other: BankQuestion) => {
  const parts = ({ areaId, level, text, positive, negative }: BankQuestion) => JSON.stringify([areaId, level, text, positive, negative]);
  return parts(one) === parts(other);
};
const sameArea = (one: BankArea, other: BankArea) => one.title === other.title && one.kind === other.kind;

type Counts = { added: number; changed: number; removed: number };
export type BankChanges = { questions: Counts; areas: Counts; reordered: boolean };

function compare<T extends { id: string }>(before: readonly T[], after: readonly T[], same: (one: T, other: T) => boolean): Counts {
  const old = new Map(before.map((one) => [one.id, one]));
  const now = new Set(after.map(({ id }) => id));
  return {
    added: after.filter(({ id }) => !old.has(id)).length,
    changed: after.filter((one) => old.has(one.id) && !same(old.get(one.id)!, one)).length,
    removed: before.filter(({ id }) => !now.has(id)).length,
  };
}

export function changesTo(before: QuestionBank, after: QuestionBank): BankChanges {
  const order = ({ areas }: QuestionBank) => areas.map(({ id }) => id).join();
  return {
    questions: compare(before.questions, after.questions, sameQuestion),
    areas: compare(before.areas, after.areas, sameArea),
    reordered: order(before) !== order(after),
  };
}

export const hasChanges = ({ questions, areas, reordered }: BankChanges) =>
  reordered || [questions, areas].some(({ added, changed, removed }) => added + changed + removed > 0);

const names = new Intl.ListFormat("en-GB");
/** Such as "2 questions added and 1 competency or value removed". */
export function inWords({ questions, areas, reordered }: BankChanges): string {
  const count = (counts: Counts, one: string, many: string) =>
    (["added", "changed", "removed"] as const).filter((kind) => counts[kind] > 0).map((kind) => `${counts[kind]} ${counts[kind] === 1 ? one : many} ${kind}`);
  const parts = [...count(questions, "question", "questions"), ...count(areas, "competency or value", "competencies or values")];
  if (parts.length === 0) return reordered ? "The order has changed" : "Nothing has changed";
  return names.format(parts);
}

/** What has to change before this can be published. */
export function bankProblem({ areas, questions }: QuestionBank): string | null {
  if (areas.length === 0) return "Add at least one competency or value.";
  if (areas.length > LIMITS.areas) return `There can be up to ${LIMITS.areas} competencies and values.`;
  if (questions.length > LIMITS.bank) return `There can be up to ${LIMITS.bank} questions.`;
  if (areas.some(({ title }) => !title.trim())) return "Every competency and value needs a name.";
  const twice = areas.find((area, index) => areas.some((other, at) => at < index && sameText(other.title, area.title)));
  if (twice) return `"${twice.title}" is there twice.`;
  const wrong = areas.find(({ id, kind }) => questions.some(({ areaId, level }) => areaId === id && (kind === "competency") !== (level !== null)));
  if (wrong) return wrong.kind === "competency" ? `Every question for "${wrong.title}" needs a level.` : `"${wrong.title}" is a value, so its questions can't have a level.`;
  return null;
}
