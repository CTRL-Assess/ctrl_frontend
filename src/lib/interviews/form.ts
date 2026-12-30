import type {
  AreaScore,
  InterviewAnswer,
  InterviewForm,
  InterviewRecord,
  InterviewResult,
  QuestionSet,
} from "@/types/interview.types";

/**
 * The rules for the form everyone conducting an interview shares. The backend
 * applies them again to what it's sent.
 */
const EMPTY_ANSWER: InterviewAnswer = { ticks: [], noEvidence: false, notes: "" };
const EMPTY_SCORE: AreaScore = { score: null, reason: "" };

/** The most the backend takes. */
export const NOTES_LIMIT = 10_000;
export const REASON_LIMIT = 4_000;

export const RESULT_LABEL: Record<InterviewResult, string> = {
  pass: "PASS",
  fail: "FAIL",
  not_agreed: "We don't agree",
};

/** Each area is scored from 1 up to this. */
export const MAX_SCORE = 5;

/** The usual standard: at least this in every area. */
const PASS_MARK = 3;

/** Why a result doesn't match its scores, if it doesn't. */
export function unusualResult({ areas }: QuestionSet, { result, scores }: InterviewForm): string | null {
  const scored = areas.map(({ id, title }) => ({ title, score: scores[id]?.score ?? null }));
  if (scored.some(({ score }) => score === null)) return null;
  const low = scored.filter(({ score }) => score! < PASS_MARK).map(({ title }) => title);
  if (result === "pass" && low.length > 0) {
    return `This is a PASS, but ${new Intl.ListFormat("en-GB").format(low)} scored under ${PASS_MARK}.`;
  }
  if (result === "fail" && low.length === 0) return `This is a FAIL, but every area scored ${PASS_MARK} or more.`;
  return null;
}

export const answerFor = (form: InterviewForm, questionId: string) => form.answers[questionId] ?? EMPTY_ANSWER;
export const scoreFor = (form: InterviewForm, areaId: string) => form.scores[areaId] ?? EMPTY_SCORE;

/* ── Filling it in ───────────────────────────────────────────── */

const withAnswer = (form: InterviewForm, questionId: string, change: Partial<InterviewAnswer>): InterviewForm => ({
  ...form,
  answers: { ...form.answers, [questionId]: { ...answerFor(form, questionId), ...change } },
});

export const withNotes = (form: InterviewForm, questionId: string, notes: string) =>
  withAnswer(form, questionId, { notes });

export function withTick(form: InterviewForm, questionId: string, indicatorId: string, ticked: boolean) {
  const others = answerFor(form, questionId).ticks.filter((id) => id !== indicatorId);
  return withAnswer(form, questionId, ticked ? { ticks: [...others, indicatorId], noEvidence: false } : { ticks: others });
}

/** Only for a question with nothing ticked, so it can't wipe what was seen. */
export const withNoEvidence = (form: InterviewForm, questionId: string, noEvidence: boolean) =>
  answerFor(form, questionId).ticks.length > 0 ? form : withAnswer(form, questionId, { noEvidence });

export const withScore = (form: InterviewForm, areaId: string, change: Partial<AreaScore>): InterviewForm => ({
  ...form,
  scores: { ...form.scores, [areaId]: { ...scoreFor(form, areaId), ...change } },
});

/** With none to tick, the notes are what's left to go on. */
export const hasSigns = ({ positive, negative }: QuestionSet["questions"][number]) =>
  positive.length + negative.length > 0;

/* ── What's left to do ───────────────────────────────────────── */

export type MissingItem = { questionId: string | null; text: string };

/** What still has to be filled in before the result can be submitted. */
export function missingItems({ questions, areas }: QuestionSet, form: InterviewForm): MissingItem[] {
  const missing: MissingItem[] = [];
  questions.forEach((question, index) => {
    const { id } = question;
    const { ticks, noEvidence, notes } = answerFor(form, id);
    if (!hasSigns(question)) {
      if (!notes.trim()) missing.push({ questionId: id, text: `Question ${index + 1}: add notes about their answer` });
    } else if (ticks.length === 0 && !noEvidence) {
      missing.push({ questionId: id, text: `Question ${index + 1}: tick what you saw, or "No evidence seen"` });
    }
  });
  for (const area of areas) {
    const { score, reason } = scoreFor(form, area.id);
    if (score !== null && reason.trim()) continue;
    missing.push({
      questionId: questions.find((question) => question.areaId === area.id)?.id ?? null,
      text: `${area.title}: add a ${score === null ? "score" : "reason for the score"}`,
    });
  }
  if (!form.result) missing.push({ questionId: null, text: "Choose the overall result" });
  if (!form.resultReason.trim()) missing.push({ questionId: null, text: "Add a reason for the overall result" });
  return missing;
}

/** Anything written in one copy of the form that isn't in another. */
export function writtenOnlyIn(
  { questions, areas }: QuestionSet,
  form: InterviewForm,
  other: InterviewForm,
): { title: string; text: string }[] {
  const written = (one: InterviewForm) => [
    ...questions.map(({ id }, index) => ({ title: `Question ${index + 1}, notes`, text: answerFor(one, id).notes })),
    ...areas.map(({ id, title }) => ({ title: `${title}, reason for the score`, text: scoreFor(one, id).reason })),
    { title: "Reason for the overall result", text: one.resultReason },
  ];
  const saved = written(other);
  return written(form).filter(({ text }, index) => text.trim() && text !== saved[index].text);
}

/* ── Where the interview is ──────────────────────────────────── */

export const conductors = ({ people }: InterviewRecord) => people.filter(({ status }) => status === "conducting");

export const nameOf = ({ people }: InterviewRecord, id: string) =>
  people.find((person) => person.id === id)?.name ?? "Someone";

/** The form can be filled in: before it's submitted, or while it's corrected. */
export const isOpen = ({ status, decidedAt }: InterviewRecord) =>
  decidedAt === null && (status === "booked" || status === "correcting");

/** An interview needs this many, unless the hiring manager allows one. */
export const ASSESSORS_NEEDED = 2;
/** The most one interview can have. Only mentioned once someone reaches it. */
export const MOST_ASSESSORS = 6;

/** Nobody has said who's there yet, so the form can only be read. */
export const isWaitingToStart = ({ status, startedAt, decidedAt }: InterviewRecord) =>
  decidedAt === null && status === "booked" && startedAt === null;

/** They can start up to an hour before the time it's booked for. */
export const startsFrom = ({ startsAt }: InterviewRecord) =>
  startsAt ? new Date(new Date(startsAt).getTime() - 60 * 60_000) : null;

export const canType = (record: InterviewRecord, viewerId: string) => isOpen(record) && record.typistId === viewerId;

/** Where a submitted result stands, and who hasn't answered yet. */
export function outcomeOf(record: InterviewRecord): {
  status: "waiting" | "agreed" | "not_agreed";
  waitingFor: string[];
} {
  const waitingFor = conductors(record).filter(({ id }) => !record.views[id]).map(({ id }) => id);
  const disagreed =
    record.form.result === "not_agreed" || Object.values(record.views).some(({ agrees }) => !agrees);
  return { status: disagreed ? "not_agreed" : waitingFor.length > 0 ? "waiting" : "agreed", waitingFor };
}
