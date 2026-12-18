import { parseReportMetrics, REPORT_VERSION } from "@/lib/assessment-report-contract";
import type { HiringManagerAssessmentResult } from "@/types/hiring-manager.types";

export type FirebaseAssignmentAssessmentReport = Readonly<{
  attemptId: string;
  campaignAssessmentId: string;
  assessmentSlug: string;
  releaseVersion: string;
  releaseId?: string;
  releaseHash?: string;
  reportVersion?: string;
  evidenceAvailability?: "available" | "unavailable" | "pending";
  status:
    | "in_progress"
    | "submitted"
    | "scoring"
    | "scored"
    | "abandoned"
    | "failed";
  resultId: string | null;
  revision: number | null;
  overallScore: number | null;
  meetsConfiguredStandard: boolean | null;
  criticalFlagCount: number | null;
  submittedAt: string | null;
  completedAt: string | null;
  /** Threshold pinned on the attempt, not a portal-side default. */
  configuredThreshold?: number;
  integrityEventCount?: number;
  integrityScore?: number | null;
  integritySignals?: {
    focusViolations: number;
    networkDrops: number;
    telemetryMissingMinutes: number;
    pageHiddenMinutes: number;
    flags: readonly string[];
  };
  /** Scoring keeps failing; surfaced so a stuck attempt is not invisible. */
  scoringStalled?: boolean;
  competencyScores?: ReadonlyArray<{
    id: string;
    label: string;
    weight: number;
    score: number;
  }>;
  criticalFlags?: ReadonlyArray<{
    id: string;
    scenarioId: string;
    label: string;
    /** Present where the release defines a risk taxonomy (SJT). */
    category?: string;
    severity?: "minor" | "moderate" | "material";
  }>;
  scenarioEvidence?: readonly unknown[];
  reportMetrics?: Readonly<Record<string, unknown>>;
}>;

export function mapFirebaseReportToHmResult(
  result: FirebaseAssignmentAssessmentReport,
): HiringManagerAssessmentResult {
  const isScored = result.status === "scored";
  const isSubmitted =
    result.status === "submitted" || result.status === "scoring";
  const isAbandoned = result.status === "abandoned";

  const reportMetrics = parseReportMetrics(result.assessmentSlug, result.reportMetrics) ?? {};
  const configuredThreshold =
    typeof result.configuredThreshold === "number"
      ? result.configuredThreshold
      : typeof reportMetrics.configuredThreshold === "number"
        ? reportMetrics.configuredThreshold
        : null;

  const metrics: Record<string, unknown> = {
    ...reportMetrics,
    attemptId: result.attemptId,
    campaignAssessmentId: result.campaignAssessmentId,
    releaseVersion: result.releaseVersion,
    releaseId: result.releaseId,
    releaseHash: result.releaseHash,
    resultId: result.resultId,
    reportVersion: result.reportVersion ?? REPORT_VERSION,
    evidenceAvailability: result.evidenceAvailability ?? "unavailable",
    revision: result.revision,
    criticalFlagCount: result.criticalFlagCount,
    attemptStatus: result.status,
    scoringStalled: result.scoringStalled === true,
    overallScore: result.overallScore,
    meetsConfiguredStandard: result.meetsConfiguredStandard,
    competencyScores: result.competencyScores ?? reportMetrics.competencyScores,
    // Prefer the derived flags: they carry severity and category, which the
    // raw scorer array does not.
    criticalFlags: reportMetrics.criticalFlags ?? result.criticalFlags,
    scenarioEvidence: result.scenarioEvidence ?? reportMetrics.scenarioEvidence,
    evidenceLabel: reportMetrics.evidenceLabel,
    wpm: reportMetrics.wpm,
    accuracy: reportMetrics.accuracy,
    passageEvidence: reportMetrics.passageEvidence,
    highPriorityAccuracy: reportMetrics.highPriorityAccuracy,
    mediumPriorityAccuracy: reportMetrics.mediumPriorityAccuracy,
    lowPriorityAccuracy: reportMetrics.lowPriorityAccuracy,
    bandAccuracy: reportMetrics.bandAccuracy,
    materialRiskFlagCount: reportMetrics.materialRiskFlagCount,
    moderateRiskFlagCount: reportMetrics.moderateRiskFlagCount,
    configuredThreshold,
  };

  return {
    id: result.resultId ?? result.attemptId,
    campaignAssessmentId: result.campaignAssessmentId,
    assessment: result.assessmentSlug,
    score:
      isScored && result.overallScore !== null ? `${result.overallScore}%` : "—",
    numericScore: isScored ? result.overallScore : null,
    assessmentStatus: isAbandoned
      ? "abandoned"
      : result.status === "failed"
        ? "marking-failed"
      : isScored
        ? "completed"
        : isSubmitted
          ? result.status === "scoring" ? "marking" : "submitted"
          : result.status === "in_progress"
            ? "in-progress"
            : result.status,
    passed: isScored ? result.meetsConfiguredStandard : null,
    completedAt: result.completedAt ?? result.submittedAt,
    wpm: typeof reportMetrics.wpm === "number" ? reportMetrics.wpm : null,
    accuracy:
      typeof reportMetrics.accuracy === "number" ? reportMetrics.accuracy : null,
    integrityScore:
      typeof result.integrityScore === "number" ? result.integrityScore : null,
    integrityEventCount:
      typeof result.integrityEventCount === "number"
        ? result.integrityEventCount
        : null,
    integritySignals: result.integritySignals ?? null,
    metrics,
    rawData: null,
  };
}
