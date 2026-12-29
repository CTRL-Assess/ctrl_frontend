import { ASSESSMENT_CATALOGUE_DEFAULTS } from "@/lib/assessment-catalog-defaults";
import { getAssessmentKey } from "@/lib/hiring-manager/assessment-matching";
import { isKnownAssessmentSlug } from "@/lib/assessment-slug";

/** CTRL's own pass mark, used until a hiring manager sets one. */
export function ctrlPassMark(slug: string): number {
  return isKnownAssessmentSlug(slug) ? ASSESSMENT_CATALOGUE_DEFAULTS[slug].passingScore : 70;
}

/** Their scoring fails anyone under this, whatever the campaign says. The server refuses less too. */
const LOWEST: Record<string, number> = { "situational-judgement": 70, prioritisation: 55 };
export const lowestPassMark = (slug: string) => LOWEST[getAssessmentKey(slug)] ?? 1;

/** What's wrong with a pass mark, or null when it can be used. */
export function passMarkProblem(slug: string, mark: number): string | null {
  const lowest = lowestPassMark(slug);
  if (Number.isInteger(mark) && mark >= lowest && mark <= 100) return null;
  return lowest > 1 ? `Enter a whole number from ${lowest} to 100.` : "Enter a whole number from 1 to 100.";
}
