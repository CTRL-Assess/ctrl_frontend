import type {
  HiringManagerAssessmentResult,
  HiringManagerCampaignDetail,
  HiringManagerRejectionEmail,
} from "@/types/hiring-manager.types";
import type { InterviewProgress } from "@/types/interview.types";
import type { HiringStepRecord } from "@/lib/hiring-steps";
import { getHmAssessmentItemStatus } from "@/lib/assessment-result-status";
import { interviewUnderway } from "@/lib/interviews/progress";
import { assessmentName, findAssessmentResultForStackEntry, getAssessmentKey } from "./assessment-matching";
import { buildCompositeStackEntries } from "./campaign-stack-score";
import { computeDecisionReadyCompositeScore } from "./composite-score";
import { getCandidateAssessmentProgress } from "./session-completion";

export type CandidateScore = {
  name: string;
  weight: number;
  status: "abandoned" | "completed" | "submitted" | "pending";
  /** Null until it's marked. */
  score: number | null;
  /** The pass mark for this campaign, if the result says. */
  standard: number | null;
  metStandard: boolean | null;
  result: HiringManagerAssessmentResult | null;
};

export type CandidateStage = "decide" | "interview" | "passed" | "rejected" | "doing" | "not_started";

/** Where someone is, in words. */
export const STAGE_NAME: Record<CandidateStage, string> = {
  decide: "Waiting for your decision",
  interview: "Interviewing",
  passed: "Passed on",
  rejected: "Rejected",
  doing: "Doing assessments",
  not_started: "Not started",
};

export type CandidateRow = {
  id: string;
  name: string;
  email?: string;
  campaignId: string;
  campaignName: string;
  role: string;
  sessionName: string;
  /** When their session starts, or the campaign if they aren't in one. */
  startsAt: string | null;
  stage: CandidateStage;
  completedAssessments: number;
  totalAssessments: number;
  scores: CandidateScore[];
  /** Null until every assessment is marked. */
  overallScore: number | null;
  /** When they finished their last assessment. */
  finishedAt: string | null;
  hmDecision: "pending" | "approved" | "rejected";
  rejectionEmail: HiringManagerRejectionEmail | null;
  /** Null unless they were passed on to recruitment. */
  hiring: HiringStepRecord | null;
  /** Null until they're sent to interview. */
  interview: InterviewProgress | null;
};

const finite = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

type Marked = Pick<HiringManagerAssessmentResult, "assessment" | "metrics">;
const flagCount = ({ metrics }: Marked) =>
  finite(metrics?.criticalFlagCount) ?? (Array.isArray(metrics?.criticalFlags) ? metrics.criticalFlags.length : 0);
/** Situational judgement's flags are answers that carry a risk, not errors. */
const flagsAreRisks = ({ assessment }: Marked) => getAssessmentKey(assessment) === "situational-judgement";
export const criticalErrorCount = (result: Marked) => (flagsAreRisks(result) ? 0 : flagCount(result));
export const riskFlagCount = (result: Marked) =>
  flagsAreRisks(result) ? (finite(result.metrics?.materialRiskFlagCount) ?? flagCount(result)) : 0;

export function buildCandidateScores(
  campaign: Pick<HiringManagerCampaignDetail, "assessmentStack" | "assessmentSettings" | "resolvedStackSummary">,
  results: HiringManagerAssessmentResult[],
): CandidateScore[] {
  return buildCompositeStackEntries(campaign).map((entry) => {
    const result = findAssessmentResultForStackEntry(entry, results);
    const status = getHmAssessmentItemStatus(result);
    const score = status === "completed" ? finite(result?.numericScore) : null;
    const standard = finite(result?.metrics?.configuredThreshold);
    return {
      name: assessmentName(entry.displayName),
      weight: entry.weight,
      status,
      score,
      standard,
      metStandard:
        status !== "completed" ? null : (result?.passed ?? (score !== null && standard !== null ? score >= standard : null)),
      result,
    };
  });
}

export function buildCandidateRows(campaigns: HiringManagerCampaignDetail[]): CandidateRow[] {
  const rows = campaigns.flatMap((campaign) =>
    campaign.joinedCandidates.map((candidate): CandidateRow => {
      const results = candidate.results ?? [];
      const stack = candidate.assessmentStack ?? campaign.assessmentStack ?? [];
      const settings = {
        assessmentStack: stack,
        assessmentSettings: campaign.assessmentSettings,
        resolvedStackSummary: campaign.resolvedStackSummary,
      };
      const { completed, total } = getCandidateAssessmentProgress({ results }, Math.max(stack.length, results.length, 1));
      const hmDecision = candidate.hmDecision ?? "pending";
      const interview = candidate.interview ?? null;
      const started = completed > 0 || results.some(({ assessmentStatus }) => assessmentStatus && assessmentStatus !== "not-started");
      const stage: CandidateStage =
        hmDecision === "approved" ? "passed"
        : hmDecision === "rejected" ? "rejected"
        : completed >= total ? (interviewUnderway(interview) ? "interview" : "decide")
        : started ? "doing" : "not_started";
      const finished = results.map(({ completedAt }) => completedAt).filter((at): at is string => Boolean(at)).sort();
      return {
        id: candidate.id,
        name: candidate.name,
        email: candidate.email,
        campaignId: candidate.campaignId ?? campaign.id,
        campaignName: candidate.campaignName ?? campaign.name,
        role: campaign.role,
        sessionName: candidate.sessionName ?? "Session",
        startsAt: candidate.startsAt ?? null,
        stage,
        completedAssessments: completed,
        totalAssessments: total,
        scores: buildCandidateScores(settings, results),
        overallScore: computeDecisionReadyCompositeScore(buildCompositeStackEntries(settings), results),
        finishedAt: completed >= total ? (finished.at(-1) ?? null) : null,
        hmDecision,
        interview,
        rejectionEmail: candidate.rejectionEmail ?? null,
        hiring: candidate.hiring ?? null,
      };
    }),
  );
  return rows.sort((a, b) =>
    `${a.campaignName}${a.sessionName}${a.name}`.localeCompare(`${b.campaignName}${b.sessionName}${b.name}`),
  );
}

export const notToldYet = (candidate: Pick<CandidateRow, "hmDecision" | "rejectionEmail">) =>
  candidate.hmDecision === "rejected" && !candidate.rejectionEmail;

export const candidateReportHref = ({ id, campaignId }: Pick<CandidateRow, "id" | "campaignId">) =>
  `/hiring-manager-dashboard/candidates/${id}/?campaignId=${campaignId}&candidateSessionId=${id}`;

/** The whole report on a page of its own, to save or print. */
export const fullReportHref = (sessionId: string, campaignId?: string) =>
  `/hiring-manager-dashboard/candidates/${encodeURIComponent(sessionId)}/full-report/${campaignId ? `?campaignId=${encodeURIComponent(campaignId)}` : ""}`;

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const numberWord = (value: number) => WORDS[value] ?? String(value);
const list = new Intl.ListFormat("en-GB", { type: "conjunction" });
/** An assessment's name inside a sentence. */
const inSentence = (name: string) => (/^[A-Z][a-z]/.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name);
const inOrder = (names: string[]) => list.format(names.map(inSentence));

/** One line on how someone did. It never says whether to hire them. */
export function describeScores(scores: CandidateScore[]): string {
  const abandoned = scores.filter(({ status }) => status === "abandoned");
  if (abandoned.length) return `Stopped before finishing ${inOrder(abandoned.map(({ name }) => name))}.`;
  const finished = scores.filter(({ status }) => status === "completed" || status === "submitted").length;
  if (finished < scores.length) return finished === 0 ? "Hasn't finished an assessment yet." : `Finished ${finished} of ${scores.length} assessments.`;
  const marked = scores.filter((item): item is CandidateScore & { score: number } => item.score !== null);
  if (marked.length < scores.length) return "Finished. Some results are still being marked.";
  const missed = scores.filter(({ metStandard }) => metStandard === false);
  if (missed.length) return `Didn't pass ${inOrder(missed.map(({ name }) => name))}.`;
  const metAll = scores.length > 0 && scores.every(({ metStandard }) => metStandard === true);
  const opening = scores.length === 1
    ? (metAll ? "Met the pass mark" : "Finished")
    : metAll ? `Met all ${numberWord(scores.length)} pass marks` : `Finished all ${numberWord(scores.length)} assessments`;
  const best = [...marked].sort((a, b) => b.score - a.score);
  return best.length > 1 && best[0]!.score > best[1]!.score ? `${opening}, strongest in ${inSentence(best[0]!.name)}.` : `${opening}.`;
}

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** What to look at first. Null while there's nothing marked to say it about. */
export function describeFlags(scores: CandidateScore[]): { tone: "ok" | "warn" | "bad"; text: string } | null {
  const abandoned = scores.filter(({ status }) => status === "abandoned").length;
  if (abandoned) return { tone: "bad", text: count(abandoned, "stopped assessment", "stopped assessments") };
  const done = scores.filter(({ status }) => status === "completed");
  if (!done.length) return null;
  const missed = done.filter(({ metStandard }) => metStandard === false);
  // Some assessments have safety rules of their own, so a good score can still fail.
  const below = missed.every(({ score, standard }) => score !== null && standard !== null && score < standard);
  const sum = (of: (result: HiringManagerAssessmentResult) => number) =>
    done.reduce((total, { result }) => total + (result ? of(result) : 0), 0);
  const parts = [
    [sum(criticalErrorCount), "critical error", "critical errors"],
    [sum(riskFlagCount), "risk flag", "risk flags"],
    [sum(({ integritySignals }) => integritySignals?.flags.length ?? 0), "integrity signal", "integrity signals"],
  ] as const;
  const found = parts.filter(([value]) => value > 0).map(([value, one, many]) => count(value, one, many));
  if (missed.length) {
    const said = below ? `Below ${missed.length === 1 ? "a pass mark" : `${missed.length} pass marks`}` : `Didn't pass ${count(missed.length, "assessment", "assessments")}`;
    return { tone: "bad", text: [said, ...found].join(", ") };
  }
  if (found.length) return { tone: "warn", text: found.join(", ") };
  return done.length === scores.length ? { tone: "ok", text: "Nothing flagged" } : null;
}

export const CHECKS = {
  any: "Anything to check",
  errors: "Critical errors",
  risks: "Risk flags",
  below: "Didn't pass an assessment",
} as const;
export type Check = keyof typeof CHECKS;
/** Whether someone's results have this to look at. */
export function hasCheck(scores: CandidateScore[], check: Check): boolean {
  const done = scores.filter(({ status }) => status === "completed");
  const has = {
    errors: () => done.some(({ result }) => result && criticalErrorCount(result) > 0),
    risks: () => done.some(({ result }) => result && riskFlagCount(result) > 0),
    below: () => done.some(({ metStandard }) => metStandard === false),
  };
  return check === "any" ? has.errors() || has.risks() || has.below() : has[check]();
}
