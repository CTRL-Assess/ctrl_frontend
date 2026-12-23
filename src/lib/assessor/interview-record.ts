import { areasFor, getArea, questionsFor, type InterviewMethod, type Stage2Interview } from "./stage2-fixtures";

/**
 * The rules for one interview's shared form. Everyone conducting works on the
 * same record: one person types, the rest see it live. Each function returns
 * the record unchanged when the person isn't allowed to make that change, so
 * a screen that is behind can't overwrite someone else's work.
 *
 * Nothing here touches the browser. The backend is expected to apply the same
 * rules when it stores real interviews.
 */

export const SCORES = [1, 2, 3, 4, 5] as const;

export type Answer = { ticks: string[]; noEvidence: boolean; notes: string };
export type AreaScore = { score: number | null; reason: string };
export type Recommendation = "recommended" | "not_recommended";
export type InterviewResult = Recommendation | "not_agreed";

/** What one assessor said about the submitted result, on their own login. */
export type AssessorView = { agrees: boolean; recommendation: Recommendation; reason: string; at: string };

type RecordContents = {
  /** By question. */
  answers: Record<string, Answer>;
  /** By competency or value. */
  scores: Record<string, AreaScore>;
  result: InterviewResult | null;
  resultReason: string;
  submission: { by: string; at: string } | null;
  views: Record<string, AssessorView>;
};

export type Correction = { by: string; at: string; reason: string; original: RecordContents };

export type InterviewRecord = RecordContents & {
  method: InterviewMethod;
  hostId: string | null;
  typistId: string | null;
  corrections: Correction[];
  /** Once the hiring manager decides, nothing can change. */
  decidedAt: string | null;
  savedAt: string | null;
};

const EMPTY_ANSWER: Answer = { ticks: [], noEvidence: false, notes: "" };
const EMPTY_SCORE: AreaScore = { score: null, reason: "" };

export const answerFor = (record: InterviewRecord, questionId: string) => record.answers[questionId] ?? EMPTY_ANSWER;
export const scoreFor = (record: InterviewRecord, areaId: string) => record.scores[areaId] ?? EMPTY_SCORE;

export function newRecord(interview: Stage2Interview): InterviewRecord {
  return {
    method: interview.method,
    hostId: null,
    typistId: null,
    answers: {},
    scores: {},
    result: null,
    resultReason: "",
    submission: null,
    views: {},
    corrections: [],
    decidedAt: null,
    savedAt: null,
  };
}

/* ── Who is doing what ───────────────────────────────────────── */

export const canType = (record: InterviewRecord, viewerId: string) =>
  record.submission === null && record.typistId === viewerId;

const isOpenTo = (interview: Stage2Interview, record: InterviewRecord, viewerId: string) =>
  record.submission === null && interview.assessorIds.includes(viewerId);

export function takeOverTyping(interview: Stage2Interview, record: InterviewRecord, viewerId: string): InterviewRecord {
  return isOpenTo(interview, record, viewerId) ? { ...record, typistId: viewerId } : record;
}

export function hostCall(interview: Stage2Interview, record: InterviewRecord, viewerId: string): InterviewRecord {
  return isOpenTo(interview, record, viewerId) ? { ...record, hostId: viewerId } : record;
}

export function switchMethod(interview: Stage2Interview, record: InterviewRecord, viewerId: string, method: InterviewMethod): InterviewRecord {
  return isOpenTo(interview, record, viewerId) ? { ...record, method } : record;
}

/* ── Filling in the form ─────────────────────────────────────── */

function editAnswer(record: InterviewRecord, viewerId: string, questionId: string, change: Partial<Answer>): InterviewRecord {
  if (!canType(record, viewerId)) return record;
  return { ...record, answers: { ...record.answers, [questionId]: { ...answerFor(record, questionId), ...change } } };
}

export const setNotes = (record: InterviewRecord, viewerId: string, questionId: string, notes: string) =>
  editAnswer(record, viewerId, questionId, { notes });

export function setTick(record: InterviewRecord, viewerId: string, questionId: string, indicatorId: string, ticked: boolean) {
  const others = answerFor(record, questionId).ticks.filter((id) => id !== indicatorId);
  return editAnswer(record, viewerId, questionId, ticked ? { ticks: [...others, indicatorId], noEvidence: false } : { ticks: others });
}

/** Only for a question with nothing ticked, so it can't wipe what was seen. */
export function setNoEvidence(record: InterviewRecord, viewerId: string, questionId: string, noEvidence: boolean) {
  if (answerFor(record, questionId).ticks.length > 0) return record;
  return editAnswer(record, viewerId, questionId, { noEvidence });
}

export function setScore(record: InterviewRecord, viewerId: string, areaId: string, change: Partial<AreaScore>): InterviewRecord {
  if (!canType(record, viewerId)) return record;
  return { ...record, scores: { ...record.scores, [areaId]: { ...scoreFor(record, areaId), ...change } } };
}

export function setResult(record: InterviewRecord, viewerId: string, change: Partial<Pick<InterviewRecord, "result" | "resultReason">>): InterviewRecord {
  return canType(record, viewerId) ? { ...record, ...change } : record;
}

/* ── Submitting, confirming and correcting ───────────────────── */

export type MissingItem = { questionId: string | null; text: string };

/** What still has to be filled in before the result can be submitted. */
export function missingItems(interview: Stage2Interview, record: InterviewRecord): MissingItem[] {
  const questions = questionsFor(interview);
  const missing: MissingItem[] = [];
  questions.forEach((question, index) => {
    const answer = answerFor(record, question.id);
    if (answer.ticks.length === 0 && !answer.noEvidence) {
      missing.push({ questionId: question.id, text: `Question ${index + 1}: tick what you saw, or "No evidence seen"` });
    }
  });
  for (const area of areasFor(interview)) {
    const { score, reason } = scoreFor(record, area.id);
    if (score !== null && reason.trim()) continue;
    missing.push({
      questionId: questions.find((question) => question.areaId === area.id)!.id,
      text: `${getArea(area.id).title}: add a ${score === null ? "score" : "reason for the score"}`,
    });
  }
  if (!record.result) missing.push({ questionId: null, text: "Choose the overall result" });
  if (!record.resultReason.trim()) missing.push({ questionId: null, text: "Add a reason for the overall result" });
  return missing;
}

export function submitResult(interview: Stage2Interview, record: InterviewRecord, viewerId: string, at: string): InterviewRecord {
  if (!canType(record, viewerId) || !record.result || missingItems(interview, record).length > 0) return record;
  return {
    ...record,
    submission: { by: viewerId, at },
    // Submitting an agreed result is the typer's own confirmation. When they
    // don't agree, everyone records their own view, the typer included.
    views: record.result === "not_agreed" ? {} : { [viewerId]: { agrees: true, recommendation: record.result, reason: "", at } },
  };
}

export function recordView(interview: Stage2Interview, record: InterviewRecord, viewerId: string, view: AssessorView): InterviewRecord {
  const allowed =
    record.submission !== null &&
    record.decidedAt === null &&
    interview.assessorIds.includes(viewerId) &&
    !record.views[viewerId] &&
    (view.agrees ? record.result === view.recommendation : view.reason.trim() !== "");
  return allowed ? { ...record, views: { ...record.views, [viewerId]: view } } : record;
}

/** Reopens the form for the person correcting it, and keeps the original. */
export function startCorrection(interview: Stage2Interview, record: InterviewRecord, viewerId: string, reason: string, at: string): InterviewRecord {
  if (!record.submission || record.decidedAt || !reason.trim() || !interview.assessorIds.includes(viewerId)) return record;
  const { answers, scores, result, resultReason, submission, views } = record;
  return {
    ...record,
    typistId: viewerId,
    submission: null,
    views: {},
    corrections: [...record.corrections, { by: viewerId, at, reason, original: { answers, scores, result, resultReason, submission, views } }],
  };
}

export const isBeingCorrected = (record: InterviewRecord) => record.submission === null && record.corrections.length > 0;

/** Puts the original back as it was. */
export function cancelCorrection(record: InterviewRecord, viewerId: string): InterviewRecord {
  const last = record.corrections.at(-1);
  if (!last || !isBeingCorrected(record) || !canType(record, viewerId)) return record;
  return { ...record, ...last.original, corrections: record.corrections.slice(0, -1) };
}

/** Where the result stands, and who hasn't answered yet. */
export function outcomeOf(interview: Stage2Interview, record: InterviewRecord) {
  const waitingFor = record.submission ? interview.assessorIds.filter((id) => !record.views[id]) : [];
  const disagreed = record.result === "not_agreed" || Object.values(record.views).some((view) => !view.agrees);
  const status = !record.submission ? "open" : disagreed ? "not_agreed" : waitingFor.length > 0 ? "waiting" : "agreed";
  return { status, waitingFor } as { status: "open" | "waiting" | "agreed" | "not_agreed"; waitingFor: string[] };
}

/* ── Made-up finished interview ──────────────────────────────── */

/** The starting record. An interview marked completed starts filled in. */
export function startingRecord(interview: Stage2Interview): InterviewRecord {
  const record = newRecord(interview);
  if (interview.status !== "completed") return record;
  const [submittedBy, ...others] = interview.assessorIds;
  const at = new Date(new Date(interview.scheduledAt).getTime() + 60 * 60 * 1000).toISOString();
  const confirmed: AssessorView = { agrees: true, recommendation: "recommended", reason: "", at };
  return {
    ...record,
    hostId: others[0] ?? submittedBy,
    typistId: submittedBy,
    answers: Object.fromEntries(
      questionsFor(interview).map((question) => [
        question.id,
        { ticks: getArea(question.areaId).positive.slice(0, 2).map((indicator) => indicator.id), noEvidence: false, notes: "Made-up notes for the prototype." },
      ]),
    ),
    scores: Object.fromEntries(areasFor(interview).map((area, index) => [area.id, { score: index % 2 ? 3 : 4, reason: "Gave a clear example and explained their part in it." }])),
    result: "recommended",
    resultReason: "Strong, specific examples throughout.",
    submission: { by: submittedBy, at },
    views: Object.fromEntries(interview.assessorIds.map((id) => [id, confirmed])),
    decidedAt: at,
    savedAt: at,
  };
}
