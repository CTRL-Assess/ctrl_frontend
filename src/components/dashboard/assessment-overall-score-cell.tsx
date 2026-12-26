"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  portalBadgeClass,
  portalLabelClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import { cn } from "@/lib/utils";
import { getHmAssessmentItemStatus } from "@/lib/assessment-result-status";
import { findAssessmentResultForStackEntry } from "@/lib/hiring-manager/assessment-matching";
import { buildCompositeStackEntries } from "@/lib/hiring-manager/campaign-stack-score";
import { computeDecisionReadyCompositeScore } from "@/lib/hiring-manager/composite-score";
import { getCandidateAssessmentProgress } from "@/lib/hiring-manager/session-completion";
import type { HiringManagerAssessmentResult } from "@/services/hiring-manager-portal-client.service";
import type { HiringManagerResolvedStackSummary } from "@/types/hiring-manager.types";

type AssessmentOverallScoreCellProps = {
  assessmentStack: string[];
  results: HiringManagerAssessmentResult[];
  assessmentSettings?: Record<string, unknown> | null;
  resolvedStackSummary?: HiringManagerResolvedStackSummary | null;
  className?: string;
};

function ScoreRingSmall({ value }: { value: number | null }) {
  const normalized =
    typeof value === "number" && Number.isFinite(value)
      ? Math.max(0, Math.min(100, value))
      : null;
  const radius = 12;
  const circumference = 2 * Math.PI * radius;
  const progress = normalized === null ? 0 : normalized / 100;

  return (
    <div className="relative h-8 w-8 shrink-0" aria-hidden="true">
      <svg className="h-8 w-8 -rotate-90" viewBox="0 0 32 32">
        <circle
          cx="16"
          cy="16"
          r={radius}
          fill="none"
          className="stroke-muted/50"
          strokeWidth="3"
        />
        <circle
          cx="16"
          cy="16"
          r={radius}
          fill="none"
          className="stroke-primary"
          strokeLinecap="round"
          strokeWidth="3"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[9px] font-semibold tabular-nums text-foreground">
          {normalized === null ? "—" : normalized}
        </span>
      </div>
    </div>
  );
}

export function AssessmentOverallScoreCell({
  assessmentStack,
  results,
  assessmentSettings,
  resolvedStackSummary,
  className,
}: AssessmentOverallScoreCellProps) {
  const stackEntries = buildCompositeStackEntries({
    assessmentStack,
    assessmentSettings,
    resolvedStackSummary,
  });

  const breakdown = stackEntries.map((entry, index) => {
    const result = findAssessmentResultForStackEntry(entry, results) ?? null;
    const status = result ? getHmAssessmentItemStatus(result) : "pending";
    const score = result?.numericScore ?? null;

    return {
      key: `${entry.displayName}-${index}`,
      name: entry.displayName,
      weight: entry.weight,
      status,
      score,
    };
  });
  const submittedCount = Math.min(
    breakdown.length,
    getCandidateAssessmentProgress({ results }, breakdown.length).completed
  );
  const overallScore = computeDecisionReadyCompositeScore(stackEntries, results);

  const statusLabel = (status: string) => {
    if (status === "completed") return "Completed";
    if (status === "submitted") return "Submitted";
    if (status === "abandoned") return "Abandoned";
    return "Pending";
  };

  const scoreDisplay = overallScore !== null ? (
      <ScoreRingSmall value={overallScore} />
    ) : breakdown.length > 0 ? (
      <span className="text-xs font-semibold tabular-nums text-muted-foreground">
        {submittedCount}/{breakdown.length}
      </span>
    ) : (
      <span className="text-xs font-semibold tabular-nums text-muted-foreground">—</span>
    );

  const cell = <div className={cn("inline-flex items-center", className)}>{scoreDisplay}</div>;

  if (breakdown.length === 0) return cell;

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="rounded-lg text-left transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={
              overallScore !== null
                ? `Overall score ${overallScore}%. See the breakdown`
                : `Assessment progress ${submittedCount} of ${breakdown.length} submitted. See the breakdown`
            }
          >
            {cell}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-sm">
          <p className={cn(portalLabelClass, "mb-2")}>Assessment breakdown</p>
          <ul className="space-y-1.5">
            {breakdown.map((row) => (
              <li key={row.key} className="flex items-start justify-between gap-4 text-xs">
                <span className="min-w-0 break-words font-medium text-foreground">{row.name}</span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums text-muted-foreground">
                  <span className={portalBadgeClass}>{statusLabel(row.status)}</span>
                  <span>{row.weight}% weight</span>
                  <span className="font-semibold text-foreground">
                    {row.score === null ? "—" : `${row.score}%`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
