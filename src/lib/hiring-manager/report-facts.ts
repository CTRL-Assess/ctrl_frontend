import { asFlags, type CriticalFlag } from "@/assessments/plugins/report/flags";
import { getAssessmentUiPlugin } from "@/assessments/plugins/registry";
import { assessmentName, getAssessmentKey } from "@/lib/hiring-manager/assessment-matching";
import { criticalErrorCount, riskFlagCount } from "@/lib/hiring-manager/candidate-rows";
import { reportStatus } from "@/lib/hiring-manager/report-presentation";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

export type ReportResult = HiringManagerCandidateReport["results"][number];

/** A figure to one decimal place at most. */
export const amount = (value: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value);
export const finite = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
export const count = (value: number, one: string, many: string) => (value === 0 ? `No ${many}` : `${value} ${value === 1 ? one : many}`);

export const resultId = (result: ReportResult) => result.campaignAssessmentId ?? result.id;
export const resultName = (result: ReportResult) => assessmentName(result.title ?? getAssessmentUiPlugin(result.assessment)?.title ?? result.assessment);
export const isMarked = (result: ReportResult) => result.assessmentStatus === "completed" && finite(result.numericScore) !== null;

/** The one or two facts that say most about how they did. */
export function headline(result: ReportResult): string {
  if (!isMarked(result)) return reportStatus(result);
  const { metrics } = result;
  switch (getAssessmentKey(result.assessment)) {
    case "typing": {
      const speed = finite(result.wpm) ?? finite(metrics?.wpm);
      const accuracy = finite(result.accuracy) ?? finite(metrics?.accuracy);
      const said = [speed === null ? null : `${Math.round(speed)} words a minute`, accuracy === null ? null : `${Math.round(accuracy)}% accurate`].filter(Boolean);
      return said.join(", ") || reportStatus(result);
    }
    case "situational-judgement":
      return count(riskFlagCount(result), "risk flag", "risk flags");
    case "prioritisation": {
      const high = finite(metrics?.highPriorityAccuracy);
      return high === null ? reportStatus(result) : `${Math.round(high)}% of high-priority incidents right`;
    }
    case "call-simulation":
      return count(finite(metrics?.criticalErrorsCount) ?? criticalErrorCount(result), "critical error", "critical errors");
    default:
      return reportStatus(result);
  }
}

/** Where the score sits against the pass mark, in words. */
export function againstPassMark(result: ReportResult): string | null {
  const score = finite(result.numericScore);
  const mark = finite(result.metrics?.configuredThreshold);
  if (!isMarked(result) || score === null) return null;
  if (mark === null) return null;
  if (typeof result.passed !== "boolean") return `Pass mark ${amount(mark)}`;
  // Some assessments have safety rules of their own, so a good score can still fail.
  if (result.passed !== score >= mark) return result.passed ? `Passed, with a pass mark of ${amount(mark)}` : "Not passed, despite the score";
  const by = Math.abs(score - mark);
  if (by < 0.05) return "Exactly the pass mark";
  return `${amount(by)} ${score > mark ? "above" : "below"} the pass mark`;
}

/** What the score adds to the overall one. */
export function whatItAdds(result: ReportResult): { adds: number; weight: number } | null {
  const score = finite(result.numericScore);
  const weight = finite(result.weight);
  return isMarked(result) && score !== null && weight !== null ? { adds: (score * weight) / 100, weight } : null;
}

export type SeriousError = { id: string; label: string; detail: string | null; question: string | null; minor: boolean };

/** How many there are, with the less serious ones counted apart. */
export function countErrors({ errors, word }: ReturnType<typeof errorsIn>) {
  const minor = errors.filter((error) => error.minor).length;
  const serious = errors.length - minor;
  if (!serious) return count(minor, `less serious ${word[0]}`, `less serious ${word[1]}`);
  return `${count(serious, ...word)}${minor ? `, ${minor} less serious` : ""}`;
}

/** What went seriously wrong in one assessment, worst first. */
export function errorsIn(result: Pick<ReportResult, "assessment" | "assessmentStatus" | "metrics">): { errors: SeriousError[]; word: readonly [one: string, many: string] } {
  const word = getAssessmentKey(result.assessment) === "situational-judgement" ? (["risk flag", "risk flags"] as const) : (["critical error", "critical errors"] as const);
  if (result.assessmentStatus !== "completed") return { errors: [], word };
  const insights = Array.isArray(result.metrics?.insights) ? (result.metrics.insights as { id?: unknown; question?: unknown }[]) : [];
  const isMinor = ({ severity }: CriticalFlag) => severity !== undefined && severity !== "material";
  const flags = asFlags(result.metrics?.criticalFlags);
  return {
    word,
    errors: [...flags].sort((a, b) => Number(isMinor(a)) - Number(isMinor(b))).map((flag, index) => {
      const question = insights.find(({ id }) => id === `flag-${flag.scenarioId}-${flag.id}`)?.question;
      const detail = [flag.category, isMinor(flag) ? "Less serious" : null, flag.scenarioId ? `In ${flag.scenarioId}` : null].filter(Boolean).join(" · ");
      return { id: `${flag.scenarioId}-${flag.id}-${index}`, label: flag.label, detail: detail || null, question: typeof question === "string" ? question : null, minor: isMinor(flag) };
    }),
  };
}
