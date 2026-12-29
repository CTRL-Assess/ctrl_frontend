import { assessmentName, isSameAssessment } from "@/lib/hiring-manager/assessment-matching";
import { passMarkProblem } from "@/lib/hiring-manager/pass-marks";

/**
 * Weights are validated as totalling 100%. Resolve each one against the
 * assessment it belongs to so the backend persists the campaign weighting
 * rather than falling back to an equal split.
 */
export function readAssessmentWeight(
  assessmentSettings: Record<string, unknown> | undefined,
  slug: string,
  selectedId: string,
): number | null {
  const weights = assessmentSettings?.weights;
  if (!weights || typeof weights !== "object" || Array.isArray(weights)) {
    return null;
  }
  const entry = Object.entries(weights as Record<string, unknown>).find(
    ([key]) => key === selectedId || key === slug || isSameAssessment(slug, key),
  );
  const value = entry ? Number(entry[1]) : Number.NaN;
  return Number.isFinite(value) ? Math.round(value) : null;
}

/** The pass mark a hiring manager set, or null to use CTRL's own. */
export function readAssessmentThreshold(
  assessmentSettings: Record<string, unknown> | undefined,
  slug: string,
): number | null {
  const threshold = (assessmentSettings?.[slug] as { threshold?: unknown } | null | undefined)?.threshold;
  if (threshold === undefined || threshold === null) return null;
  const problem = typeof threshold === "number" ? passMarkProblem(slug, threshold) : "Enter a whole number.";
  if (problem) throw new Error(`The pass mark for ${assessmentName(slug)} can't be used. ${problem}`);
  return threshold as number;
}

export function validateAssessmentStackPayload(input: {
  assessmentDocumentIds: string[];
  assessmentSettings?: Record<string, unknown> | null;
}): string | null {
  const weights = input.assessmentSettings?.weights;
  if (!weights || typeof weights !== "object" || Array.isArray(weights)) {
    return "Give each assessment a weight";
  }

  const weightValues = Object.values(weights as Record<string, unknown>);
  if (weightValues.length !== input.assessmentDocumentIds.length) {
    return "Give every assessment you chose a weight";
  }

  const total = weightValues.reduce<number>((sum, value) => {
    const numeric = typeof value === "number" ? value : Number(value);
    return sum + (Number.isFinite(numeric) ? numeric : Number.NaN);
  }, 0);

  if (!Number.isFinite(total) || total !== 100) {
    return "The assessment weights must add up to 100% before you save.";
  }

  return null;
}
