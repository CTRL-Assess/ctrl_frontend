"use client";

import { useState } from "react";
import { Headset, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SupportForm } from "@/components/dashboard/client/portal/support-form";
import { normalizeSlug } from "@/lib/assessment-slug";
import {
  buildAssessmentRecoveryTicket,
  formatAbandonSnapshotSummary,
} from "@/lib/assessment-abandon-summary";
import {
  type AssessmentRecoveryMode,
  type CandidateAssessmentAttempt,
} from "@/services/assessment-attempt.service";

type AssessmentAbandonedActionsProps = {
  candidateSessionDocumentId: string;
  assessmentSlug: string;
  assessmentLabel: string;
  candidateName: string;
  candidateEmail?: string | null;
  campaignName?: string | null;
  snapshot?: Record<string, unknown> | null;
  contentVersion?: string | null;
  abandonReason?: string | null;
  abandonedAt?: string | null;
  attemptDocumentId?: string | null;
  attemptStatus?: CandidateAssessmentAttempt["attemptStatus"];
  compact?: boolean;
  recoverFn?: (input: {
    candidateSessionDocumentId: string;
    assessmentSlug: string;
    action: AssessmentRecoveryMode;
    contentVersion?: string | null;
    attemptDocumentId?: string | null;
  }) => Promise<CandidateAssessmentAttempt>;
  versionsUrl?: string;
};

export function AssessmentAbandonedActions({
  candidateSessionDocumentId,
  assessmentSlug,
  assessmentLabel,
  candidateName,
  candidateEmail,
  campaignName,
  snapshot,
  contentVersion,
  abandonReason,
  abandonedAt,
  attemptDocumentId,
  attemptStatus,
  compact = false,
  recoverFn: _recoverFn,
  versionsUrl: _versionsUrl,
}: AssessmentAbandonedActionsProps) {
  const [asking, setAsking] = useState(false);
  const canRecover = attemptStatus === "interrupted_locked" || !attemptStatus;

  const ticket = buildAssessmentRecoveryTicket({
    candidateName,
    candidateEmail,
    candidateSessionDocumentId,
    assessmentSlug,
    assessmentLabel,
    campaignName,
    snapshot,
    contentVersion,
    abandonReason,
    abandonedAt,
  });

  const summary = formatAbandonSnapshotSummary(assessmentSlug, snapshot, contentVersion);

  return (
    <div className={compact ? "space-y-2" : "mt-3 space-y-3 rounded-xl border border-warning/20 bg-warning/5 p-3"}>
      {!compact ? (
        <p className="text-xs text-warning/80">{summary}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {canRecover ? (
          <span className="inline-flex min-h-9 items-center gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 text-xs font-semibold text-foreground">
            <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" /> The candidate can start again with new incidents
          </span>
        ) : null}
        <Button type="button" size="sm" variant="outline" onClick={() => setAsking(true)}>
          <Headset className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
          Ask support
        </Button>
        {asking ? (
          <SupportForm
            kind="ticket"
            start={{ about: ticket.category, subject: ticket.subject.slice(0, 200), text: ticket.description }}
            onClose={() => setAsking(false)}
          />
        ) : null}
      </div>
    </div>
  );
}

export function formatAbandonedAssessmentSummary(
  assessmentName: string,
  rawData?: Record<string, unknown> | null,
  contentVersion?: string | null
) {
  return formatAbandonSnapshotSummary(
    normalizeSlug(assessmentName),
    rawData && typeof rawData === "object" && !("abandoned" in rawData && Object.keys(rawData).length === 1)
      ? rawData
      : null,
    contentVersion
  );
}
