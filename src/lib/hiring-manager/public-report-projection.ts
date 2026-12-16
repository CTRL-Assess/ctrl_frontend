import type { HiringManagerAssessmentResult } from "@/types/hiring-manager.types";

/** Fields allowed in the hiring-manager report presentation payload. */
export function publicAssessmentResults(results: readonly HiringManagerAssessmentResult[]): HiringManagerAssessmentResult[] {
  return results.map((result) => ({
    id: result.id,
    campaignAssessmentId: result.campaignAssessmentId,
    assessment: result.assessment,
    title: result.title,
    weight: result.weight,
    score: result.score,
    numericScore: result.numericScore,
    assessmentStatus: result.assessmentStatus,
    completedAt: result.completedAt,
    metrics: { releaseVersion: result.metrics?.releaseVersion },
  }));
}
