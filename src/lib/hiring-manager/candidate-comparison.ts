import { getAssessmentUiPlugin } from "@/assessments/plugins/registry";
import { reportStatus } from "@/lib/hiring-manager/report-presentation";
import type {
  HiringManagerAssessmentResult,
  HiringManagerCandidateReport,
} from "@/types/hiring-manager.types";

/**
 * Side-by-side comparison of 2–4 candidate reports from one campaign.
 *
 * Pure: takes the same validated reports the single-candidate view renders, so
 * the comparison can never show a number the full report would not.
 */

export const MIN_COMPARE = 2;
export const MAX_COMPARE = 4;

export type CompareSelection = { candidateSessionId: string; campaignId: string };

/** Why the Compare button is disabled, or null when the selection can be compared. */
export function compareSelectionBlocker(selection: readonly CompareSelection[]): string | null {
  if (selection.length < MIN_COMPARE) return `Select at least ${MIN_COMPARE} candidates to compare.`;
  if (selection.length > MAX_COMPARE) return `Compare up to ${MAX_COMPARE} candidates at a time.`;
  if (new Set(selection.map((item) => item.campaignId)).size > 1) {
    return "Only candidates from the same campaign can be compared.";
  }
  return null;
}

export function compareHref(ids: readonly string[]): string {
  return `/hiring-manager-dashboard/candidates/compare?ids=${ids.map(encodeURIComponent).join(",")}`;
}

/** Unique, non-empty ids from `?ids=a,b,c`, in the order given. */
export function parseCompareIds(raw: string | null | undefined): string[] {
  const ids = (raw ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  return Array.from(new Set(ids));
}

export type BestDirection = "higher" | "lower" | "none";

/** Headline metrics where a smaller number is the better outcome. */
const LOWER_IS_BETTER = new Set([
  "competencyBelowFloorCount",
  "criticalFlagCount",
  "criticalMisprioritisationCount",
  "criticalErrorsCount",
]);

/**
 * Indexes of the best value in a row. Empty when fewer than two candidates have
 * a value or every value is the same, so ties across the board are not flagged.
 */
export function bestIndexes(values: readonly (number | null)[], direction: BestDirection): number[] {
  if (direction === "none") return [];
  const present = values.filter((value): value is number => value !== null);
  if (present.length < 2) return [];
  const target = direction === "higher" ? Math.max(...present) : Math.min(...present);
  if (present.every((value) => value === target)) return [];
  return values.flatMap((value, index) => (value === target ? [index] : []));
}

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const formatNumber = (value: number) =>
  new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value);

export type ComparisonMetricRow = {
  key: string;
  label: string;
  direction: BestDirection;
  cells: Array<{ display: string; value: number | null }>;
  best: number[];
};

export type ComparisonAssessmentCell = {
  result: HiringManagerAssessmentResult | null;
  /** Score shown only when the assessment is completed. */
  score: number | null;
  threshold: number | null;
  standardMet: boolean | null;
  statusLabel: string;
  weight: number | null;
  releaseVersion: string | null;
};

export type ComparisonAssessmentRow = {
  slug: string;
  title: string;
  cells: ComparisonAssessmentCell[];
  scoreBest: number[];
  metrics: ComparisonMetricRow[];
  /** Like-for-like problems that make this row unsafe to compare directly. */
  warnings: string[];
};

export type ComparisonCandidate = {
  sessionId: string;
  name: string;
  campaignId: string;
  decisionLabel: string;
  progressLabel: string;
  complete: boolean;
};

export type CandidateComparison = {
  candidates: ComparisonCandidate[];
  campaignNames: string[];
  sameCampaign: boolean;
  overall: { values: (number | null)[]; best: number[]; warnings: string[] };
  standards: { values: Array<{ met: number; total: number }>; best: number[] };
  assessments: ComparisonAssessmentRow[];
  risks: { values: number[]; best: number[] };
};

const DECISION_LABELS: Record<string, string> = {
  approved: "Moved forward",
  rejected: "Rejected",
  pending: "Decision pending",
};

function isComplete(report: HiringManagerCandidateReport) {
  return (
    report.results.length > 0 &&
    report.results.every((result) => result.assessmentStatus === "completed" && result.numericScore !== null)
  );
}

function riskCount(report: HiringManagerCandidateReport): number {
  return report.results.reduce((total, result) => {
    const insights = result.metrics?.insights;
    if (!Array.isArray(insights)) return total;
    return total + insights.filter((item) => item?.kind === "explore" && typeof item.evidence === "string").length;
  }, 0);
}

function metricCell(result: HiringManagerAssessmentResult | null, key: string, suffix?: string, maximumKey?: string) {
  const scored = result?.assessmentStatus === "completed";
  const raw = scored ? result?.metrics?.[key] : null;
  if (typeof raw === "string" && raw) return { display: raw, value: null };
  const value = num(raw);
  if (value === null) return { display: "—", value: null };
  const maximum = maximumKey ? num(result?.metrics?.[maximumKey]) : null;
  if (maximum !== null) {
    // Compare as a share of the maximum so a different paper length cannot win.
    return {
      display: `${formatNumber(value)} / ${formatNumber(maximum)}`,
      value: maximum > 0 ? value / maximum : null,
    };
  }
  return { display: `${formatNumber(value)}${suffix ?? ""}`, value };
}

function distinct<T>(values: readonly (T | null)[]): T[] {
  return Array.from(new Set(values.filter((value): value is T => value !== null)));
}

export function buildCandidateComparison(reports: readonly HiringManagerCandidateReport[]): CandidateComparison {
  const candidates: ComparisonCandidate[] = reports.map((report) => {
    const completed = report.results.filter(
      (result) => result.assessmentStatus === "completed" && result.numericScore !== null,
    ).length;
    return {
      sessionId: report.sessionId,
      name: report.candidate.name,
      campaignId: report.campaign.documentId,
      decisionLabel: DECISION_LABELS[report.hmDecision ?? "pending"] ?? "Decision pending",
      progressLabel: `${completed} of ${report.results.length} assessments complete`,
      complete: isComplete(report),
    };
  });

  // Rows follow the first report's stack, then anything only others have.
  const slugs: string[] = [];
  for (const report of reports) {
    for (const result of report.results) {
      if (!slugs.includes(result.assessment)) slugs.push(result.assessment);
    }
  }

  const assessments: ComparisonAssessmentRow[] = slugs.map((slug) => {
    const plugin = getAssessmentUiPlugin(slug);
    const cells: ComparisonAssessmentCell[] = reports.map((report) => {
      const result = report.results.find((item) => item.assessment === slug) ?? null;
      const completed = result?.assessmentStatus === "completed";
      const releaseVersion = result?.metrics?.releaseVersion;
      return {
        result,
        score: completed ? num(result?.numericScore) : null,
        threshold: num(result?.metrics?.configuredThreshold),
        standardMet: completed ? (result?.passed ?? null) : null,
        statusLabel: result ? reportStatus(result) : "Not in this candidate's stack",
        weight: num(result?.weight),
        releaseVersion: typeof releaseVersion === "string" && releaseVersion ? releaseVersion : null,
      };
    });
    const title =
      reports.flatMap((report) => report.results).find((result) => result.assessment === slug)?.title ??
      plugin?.title ??
      slug;

    const warnings: string[] = [];
    if (cells.some((cell) => cell.result === null)) {
      warnings.push("Not every candidate took this assessment.");
    }
    const versions = distinct(cells.map((cell) => cell.releaseVersion));
    if (versions.length > 1) {
      warnings.push(`Different assessment versions (${versions.join(", ")}). Scores may not be like-for-like.`);
    }
    const weights = distinct(cells.map((cell) => cell.weight));
    if (weights.length > 1) {
      warnings.push(`Different campaign weights (${weights.map((weight) => `${formatNumber(weight)}%`).join(", ")}).`);
    }

    const metrics: ComparisonMetricRow[] = (plugin?.headlineMetrics ?? []).slice(0, 3).map((metric) => {
      const metricCells = cells.map((cell) => metricCell(cell.result, metric.key, metric.suffix, metric.maximumKey));
      const numeric = metricCells.some((cell) => cell.value !== null);
      const direction: BestDirection = !numeric ? "none" : LOWER_IS_BETTER.has(metric.key) ? "lower" : "higher";
      return {
        key: metric.key,
        label: metric.label,
        direction,
        cells: metricCells,
        best: bestIndexes(metricCells.map((cell) => cell.value), direction),
      };
    });

    return {
      slug,
      title,
      cells,
      scoreBest: bestIndexes(cells.map((cell) => cell.score), "higher"),
      metrics,
      warnings,
    };
  });

  const overallValues = reports.map((report, index) =>
    candidates[index]?.complete ? num(report.compositeScore) : null,
  );
  const overallWarnings: string[] = [];
  if (assessments.some((row) => row.warnings.some((warning) => warning.startsWith("Different campaign weights")))) {
    overallWarnings.push("Campaign weights differ between candidates, so weighted scores are not like-for-like.");
  }
  if (assessments.some((row) => row.cells.some((cell) => cell.result === null))) {
    overallWarnings.push("Candidates were assessed on different assessment stacks.");
  }
  if (assessments.some((row) => row.warnings.some((warning) => warning.startsWith("Different assessment versions")))) {
    overallWarnings.push("Some assessments were taken on different versions; see the flagged rows below.");
  }

  const standardsValues = reports.map((report) => ({
    met: report.results.filter((result) => result.assessmentStatus === "completed" && result.passed === true).length,
    total: report.results.length,
  }));
  const riskValues = reports.map(riskCount);
  const campaignNames = distinct(reports.map((report) => report.campaign.name));

  return {
    candidates,
    campaignNames,
    sameCampaign: new Set(reports.map((report) => report.campaign.documentId)).size <= 1,
    overall: { values: overallValues, best: bestIndexes(overallValues, "higher"), warnings: overallWarnings },
    standards: {
      values: standardsValues,
      best: bestIndexes(
        standardsValues.map((value) => value.met),
        "higher",
      ),
    },
    assessments,
    // Risks are only comparable once every report is complete; otherwise fewer
    // observations would look like a better candidate.
    risks: {
      values: riskValues,
      best: candidates.every((candidate) => candidate.complete) ? bestIndexes(riskValues, "lower") : [],
    },
  };
}
