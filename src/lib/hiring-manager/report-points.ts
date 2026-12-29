import { assessmentName } from "@/lib/hiring-manager/assessment-matching";
import type { HiringManagerAssessmentResult } from "@/types/hiring-manager.types";

/** Something scoring noticed about how they did. */
export type Insight = { id: string; kind: "strength" | "explore"; title: string; evidence: string; question?: string };
/** Good did well. Weaker is a pass that's their weakest area. Bad is below a minimum, or a risk flag. */
export type PointTone = "good" | "weaker" | "bad";
export type ReportPoint = { id: string; tone: PointTone; label: string; title: string; evidence: string; question?: string };

export function isInsight(value: unknown): value is Insight {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && typeof item.title === "string" &&
    typeof item.evidence === "string" && (item.kind === "strength" || item.kind === "explore") &&
    (item.question === undefined || typeof item.question === "string");
}

/** Scoring says when a weak area is only weak next to their others. That isn't a fail. */
const isRelative = (evidence: string) => /\brelative\b/i.test(evidence);

function labelOf({ kind, evidence }: Insight, tone: PointTone) {
  if (kind === "strength") return "Strength";
  if (tone === "weaker") return "Weakest area";
  if (/\bbelow\b|\bminimum\b/i.test(evidence)) return "Below the minimum";
  return /risk rule/i.test(evidence) ? "Risk flag" : "To check";
}

/** Scoring's own sentences are precise but stiff, so say the usual ones plainly. */
function plainly(evidence: string, tone: PointTone) {
  const score = /^(\d+(?:\.\d+)?)\/100\b/.exec(evidence)?.[1];
  if (!score) return evidence;
  const minimum = /minimum (?:of|is) (\d+(?:\.\d+)?)/.exec(evidence)?.[1];
  if (tone === "good") return `${score} out of 100, ${/joint highest/.test(evidence) ? "their joint best area" : "their best area"} here.`;
  if (tone === "bad" && minimum) return `${score} out of 100. The minimum is ${minimum}.`;
  return tone === "weaker" ? `${score} out of 100, their lowest area here. This alone isn't a fail.` : evidence;
}

export function toPoint(item: Insight): ReportPoint {
  const tone: PointTone = item.kind === "strength" ? "good" : isRelative(item.evidence) ? "weaker" : "bad";
  return {
    id: item.id,
    tone,
    label: labelOf(item, tone),
    title: item.title.replace(/\s+[—-]\s+relative strength$/i, ""),
    evidence: plainly(item.evidence, tone),
    question: item.question,
  };
}

export const pointsFrom = (insights: unknown): ReportPoint[] => (Array.isArray(insights) ? insights.filter(isInsight).map(toPoint) : []);

type Result = Pick<HiringManagerAssessmentResult, "assessment" | "metrics"> & { title?: string | null };
/** Every point in a report, with the assessment it's from. */
export const pointsIn = <T extends Result>(results: readonly T[]) =>
  results.flatMap((result) => pointsFrom(result.metrics?.insights).map((point) => ({ ...point, from: assessmentName(result.title ?? result.assessment), result })));
