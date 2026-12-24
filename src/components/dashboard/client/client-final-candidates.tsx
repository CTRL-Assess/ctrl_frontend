"use client";

import { useEffect, useMemo, useState } from "react";
import { Mail, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ClientErrorBanner,
  ClientPageHeader,
  ClientRefreshButton,
} from "@/components/dashboard/client/client-portal-ui";
import {
  PortalEmptyState,
  portalBadgeClass,
  portalCardClass,
} from "@/components/dashboard/portal/portal-ui";
import {
  ClientCandidateCardSkeleton,
  PortalSkeletonRegion,
} from "@/components/dashboard/portal/portal-skeletons";
import { ClientCandidateAssessmentPanel } from "@/components/dashboard/client/client-candidate-assessment-panel";
import { ClientCandidateOutreachDialog } from "@/components/dashboard/client/client-candidate-outreach-dialog";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { NotProceedingDialog } from "@/components/dashboard/client/client-not-proceeding";
import { SharedCandidateNotesPanel } from "@/components/dashboard/shared-candidate-notes-panel";
import { useClientPortal } from "@/context/client-portal-provider";
import {
  HIRING_STEP_LABELS,
  HIRING_STEPS,
  hiringStepDetail,
  type HiringStep,
} from "@/lib/hiring-steps";
import type { ClientSharedCandidate } from "@/types/client-portal";
import { cn } from "@/lib/utils";

const currentStep = ({ steps }: ClientSharedCandidate): HiringStep =>
  steps.at(-1)?.step ?? "passed_on";

/** The buttons for each step. "Not proceeding" is separate, as it needs a reason. */
const MOVES: Record<HiringStep, ReadonlyArray<{ to: HiringStep; label: string; main?: boolean }>> = {
  passed_on: [{ to: "checks_in_progress", label: "Start checks", main: true }],
  checks_in_progress: [
    { to: "hired", label: "Mark as hired", main: true },
    { to: "passed_on", label: "Stop checks" },
  ],
  hired: [{ to: "checks_in_progress", label: "Undo hired" }],
  not_proceeding: [{ to: "checks_in_progress", label: "Reopen" }],
};
const CAN_STOP: ReadonlySet<HiringStep> = new Set(["passed_on", "checks_in_progress"]);

/** Everyone the hiring managers passed on, for recruitment to check and hire. */
export function ClientFinalCandidates() {
  const { sharedCandidates, sharedLoading, sharedError, loadOverview, loadSharedCandidates } =
    useClientPortal();
  const [filter, setFilter] = useState<HiringStep | "all">("all");
  const [stopping, setStopping] = useState<ClientSharedCandidate | null>(null);

  useEffect(() => {
    void loadSharedCandidates();
  }, [loadSharedCandidates]);

  const counts = useMemo(() => {
    const result = { all: sharedCandidates.length } as Record<HiringStep | "all", number>;
    for (const step of HIRING_STEPS) result[step] = 0;
    for (const candidate of sharedCandidates) result[currentStep(candidate)] += 1;
    return result;
  }, [sharedCandidates]);
  const shown = sharedCandidates.filter(
    (candidate) => filter === "all" || currentStep(candidate) === filter,
  );

  return (
    <div className="relative mx-auto max-w-7xl space-y-6">
      <ClientPageHeader
        title="Final candidates"
        description="Candidates your hiring managers recommended for hire. Start their checks, then mark them as hired."
        notice={sharedError ? <ClientErrorBanner message={sharedError} /> : null}
        action={
          <ClientRefreshButton
            onClick={() => {
              void loadOverview(true);
              void loadSharedCandidates(true);
            }}
            loading={sharedLoading}
          />
        }
      />

      {/* Placeholders only before the first response; refreshes keep the cards. */}
      {sharedCandidates.length === 0 ? (
        sharedLoading ? (
          <PortalSkeletonRegion label="Loading candidates…" className="space-y-4">
            <ClientCandidateCardSkeleton />
            <ClientCandidateCardSkeleton />
          </PortalSkeletonRegion>
        ) : sharedError ? null : (
          <PortalEmptyState
            icon={UserCheck}
            title="No candidates yet"
            description="When a hiring manager recommends someone for hire, they appear here and you get an email."
          />
        )
      ) : (
        <>
          <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
            {(["all", ...HIRING_STEPS] as const).map((step) => (
              <Button
                key={step}
                type="button"
                variant={filter === step ? "default" : "outline"}
                aria-pressed={filter === step}
                className="min-h-11 rounded-md sm:min-h-10"
                onClick={() => setFilter(step)}
              >
                {step === "all" ? "All" : HIRING_STEP_LABELS[step]}{" "}
                <span className="ml-1 tabular-nums">{counts[step]}</span>
              </Button>
            ))}
          </div>
          {shown.length > 0 ? (
            <ul aria-label="Final candidates" className="space-y-4">
              {shown.map((candidate) => (
                <CandidateCard
                  key={candidate.documentId}
                  candidate={candidate}
                  onStop={() => setStopping(candidate)}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nobody is at this step.</p>
          )}
        </>
      )}

      {stopping ? (
        <NotProceedingDialog candidate={stopping} onClose={() => setStopping(null)} />
      ) : null}
    </div>
  );
}

function CandidateCard({
  candidate,
  onStop,
}: {
  candidate: ClientSharedCandidate;
  onStop: () => void;
}) {
  const { can, setHiringStep } = useClientPortal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const step = currentStep(candidate);

  const move = async (to: HiringStep) => {
    setBusy(true);
    setError(null);
    try {
      await setHiringStep(candidate, to);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li aria-label={candidate.candidateName} className={cn(portalCardClass, "space-y-4 p-5")}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 break-words font-display text-base font-semibold text-foreground">
              {candidate.candidateName}
            </h2>
            <Badge variant="outline" className={portalBadgeClass}>
              {HIRING_STEP_LABELS[step]}
            </Badge>
          </div>
          <p className="break-all text-sm text-muted-foreground">{candidate.candidateEmail}</p>
          <p className="break-words text-sm text-muted-foreground">
            {candidate.role} · {candidate.campaignName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 lg:shrink-0 lg:justify-end">
          {MOVES[step].map(({ to, label, main }) => (
            <Button
              key={to}
              type="button"
              variant={main ? "default" : "outline"}
              className="min-h-11 rounded-md sm:min-h-10"
              disabled={busy}
              onClick={() => void move(to)}
            >
              {label}
            </Button>
          ))}
          {CAN_STOP.has(step) ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 rounded-md sm:min-h-10"
              disabled={busy}
              onClick={onStop}
            >
              Not proceeding
            </Button>
          ) : null}
          <ClientCandidateOutreachDialog
            candidate={candidate}
            firstTemplate={step === "not_proceeding" ? "not_proceeding" : "inperson"}
          >
            <Button
              variant="outline"
              className="min-h-11 gap-2 rounded-md sm:min-h-10"
              disabled={!candidate.candidateEmail}
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              Send message
            </Button>
          </ClientCandidateOutreachDialog>
        </div>
      </div>
      <Problem text={error} />

      <ol aria-label="What has happened" className="space-y-2 border-t border-border pt-4">
        {candidate.steps.map((record, index) => (
          <li key={record.at + record.step} className="text-sm">
            <span
              className={cn(
                "font-medium",
                index === candidate.steps.length - 1 ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {record.step !== "passed_on"
                ? HIRING_STEP_LABELS[record.step]
                : index === 0
                  ? "Recommended for hire"
                  : "Checks stopped"}
            </span>
            <span className="text-muted-foreground"> · {hiringStepDetail(record)}</span>
          </li>
        ))}
      </ol>

      {can("reports") ? (
        <ClientCandidateAssessmentPanel sharedCandidateDocumentId={candidate.documentId} />
      ) : null}
      <SharedCandidateNotesPanel
        sharedCandidateDocumentId={candidate.documentId}
        portal="client"
      />
    </li>
  );
}
