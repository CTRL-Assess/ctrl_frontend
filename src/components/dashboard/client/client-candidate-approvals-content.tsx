"use client";

import { useEffect, useState } from "react";
import { BriefcaseBusiness, Mail, RotateCcw, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ClientErrorBanner,
  ClientPageHeader,
  ClientRefreshButton,
} from "@/components/dashboard/client/client-portal-ui";
import {
  PortalEmptyState,
  PortalPanel,
  PortalSectionHeader,
  portalBadgeClass,
  portalCardClass,
} from "@/components/dashboard/portal/portal-ui";
import {
  ClientCandidateCardSkeleton,
  PortalSkeletonRegion,
} from "@/components/dashboard/portal/portal-skeletons";
import { useClientPortal } from "@/context/client-portal-provider";
import { ClientCandidateOutreachDialog } from "@/components/dashboard/client/client-candidate-outreach-dialog";
import { ClientCandidateAssessmentPanel } from "@/components/dashboard/client/client-candidate-assessment-panel";
import { SharedCandidateNotesPanel } from "@/components/dashboard/shared-candidate-notes-panel";
import type { ClientSharedCandidate } from "@/types/client-portal";
import { cn } from "@/lib/utils";

const REVIEW_STATUS_LABELS: Record<ClientSharedCandidate["reviewStatus"], string> = {
  pending_review: "Pending review",
  reviewed: "Reviewed",
  progressed: "Progressed",
  hired: "Hired",
  rejected: "Rejected",
};

function ReviewStatusBadge({ status }: { status: ClientSharedCandidate["reviewStatus"] }) {
  return (
    <Badge variant="outline" className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", portalBadgeClass)}>
      {REVIEW_STATUS_LABELS[status]}
    </Badge>
  );
}

export function ClientCandidateApprovalsContent() {
  const {
    sharedCandidates,
    sharedLoading,
    error,
    can,
    reviewingCandidateId,
    loadOverview,
    loadSharedCandidates,
    updateSharedCandidateStatus,
    reopenSharedCandidateStatus,
  } = useClientPortal();
  const [reopenTarget, setReopenTarget] = useState<ClientSharedCandidate | null>(null);
  const [reopenReason, setReopenReason] = useState("");
  // Placeholders only before the first response; refreshes keep the cards.
  const isFirstLoad = sharedLoading && sharedCandidates.length === 0;

  useEffect(() => {
    void loadSharedCandidates();
  }, [loadSharedCandidates]);

  const pendingCount = sharedCandidates.filter((c) => c.reviewStatus === "pending_review").length;

  return (
    <div className="relative mx-auto max-w-7xl space-y-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <ClientPageHeader
        title="Candidate reviews"
        description="Candidates recommended by hiring managers after assessment review."
        notice={
          error ? (
            <ClientErrorBanner message={error} />
          ) : pendingCount > 0 ? (
            <ClientErrorBanner tone="info">
              {pendingCount} candidate{pendingCount === 1 ? "" : "s"} awaiting your review.
            </ClientErrorBanner>
          ) : null
        }
        action={
          <ClientRefreshButton
            onClick={() => {
              void loadOverview(true);
              void loadSharedCandidates(undefined, true);
            }}
            loading={sharedLoading}
          />
        }
      />

      <PortalPanel>
        <div className="space-y-6 p-6">
          <PortalSectionHeader
            eyebrow="Candidate queue"
            title="Recommended candidates"
            description="Hiring managers share candidates here when they pass assessment review. Track status and contact candidates directly."
          />

          {isFirstLoad && (
            <PortalSkeletonRegion label="Loading candidates…" className="space-y-4">
              <ClientCandidateCardSkeleton />
              <ClientCandidateCardSkeleton />
            </PortalSkeletonRegion>
          )}

          {!sharedLoading && sharedCandidates.length === 0 && (
            <PortalEmptyState
              icon={UserCheck}
              title="No candidates yet"
              description="When a hiring manager recommends a candidate, they will appear here."
            />
          )}

          {!isFirstLoad && sharedCandidates.length > 0 && (
            <ul className="space-y-4">
              {sharedCandidates.map((candidate) => (
                <li
                  key={candidate.documentId}
                  className={cn(portalCardClass, "p-5")}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <ReviewStatusBadge status={candidate.reviewStatus} />
                        <Badge variant="outline" className="rounded-lg text-xs">
                          {candidate.campaignName}
                        </Badge>
                      </div>
                      <div>
                        <p className="font-display text-base font-semibold text-foreground">
                          {candidate.candidateName}
                        </p>
                        {candidate.candidateEmail ? (
                          <p className="text-sm text-muted-foreground">{candidate.candidateEmail}</p>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {candidate.role} · Recommended by {candidate.hiringManagerName}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row sm:items-start">
                      <div className="flex flex-wrap gap-2">
                        {candidate.reviewStatus === "pending_review" ? (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="min-h-10 rounded-md font-semibold"
                              disabled={reviewingCandidateId === candidate.documentId}
                              onClick={() =>
                                void updateSharedCandidateStatus(candidate.documentId, "reviewed")
                              }
                            >
                              Mark reviewed
                            </Button>
                            <Button
                              variant="default"
                              size="sm"
                              className="min-h-10 rounded-md font-semibold"
                              disabled={reviewingCandidateId === candidate.documentId}
                              onClick={() =>
                                void updateSharedCandidateStatus(candidate.documentId, "progressed")
                              }
                            >
                              Progress
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="min-h-10 rounded-md font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive"
                              disabled={reviewingCandidateId === candidate.documentId}
                              onClick={() =>
                                void updateSharedCandidateStatus(candidate.documentId, "rejected")
                              }
                            >
                              Reject
                            </Button>
                          </>
                        ) : null}
                        {candidate.reviewStatus === "reviewed" ? (
                          <>
                            <Button size="sm" className="min-h-10 rounded-md font-semibold" disabled={reviewingCandidateId === candidate.documentId} onClick={() => void updateSharedCandidateStatus(candidate.documentId, "progressed")}>Progress</Button>
                            <Button variant="outline" size="sm" className="min-h-10 rounded-md font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={reviewingCandidateId === candidate.documentId} onClick={() => void updateSharedCandidateStatus(candidate.documentId, "rejected")}>Reject</Button>
                          </>
                        ) : null}
                        {candidate.reviewStatus === "progressed" ? (
                          <>
                            <Button size="sm" className="min-h-10 gap-2 rounded-md font-semibold" disabled={reviewingCandidateId === candidate.documentId} onClick={() => void updateSharedCandidateStatus(candidate.documentId, "hired")}><BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />Mark hired</Button>
                            <Button variant="outline" size="sm" className="min-h-10 rounded-md font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={reviewingCandidateId === candidate.documentId} onClick={() => void updateSharedCandidateStatus(candidate.documentId, "rejected")}>Reject</Button>
                          </>
                        ) : null}
                        {candidate.reviewStatus === "hired" || candidate.reviewStatus === "rejected" ? (
                          <Button variant="outline" size="sm" className="min-h-10 gap-2 rounded-md font-semibold" disabled={reviewingCandidateId === candidate.documentId} onClick={() => { setReopenTarget(candidate); setReopenReason(""); }}><RotateCcw className="h-4 w-4" aria-hidden="true" />Reopen outcome</Button>
                        ) : null}
                      </div>
                      <ClientCandidateOutreachDialog candidate={candidate}>
                        <Button
                          variant="outline"
                          className="min-h-10 gap-2 rounded-md font-semibold"
                          disabled={!candidate.candidateEmail}
                        >
                          <Mail className="h-4 w-4" aria-hidden="true" />
                          Send message
                        </Button>
                      </ClientCandidateOutreachDialog>
                    </div>
                  </div>
                  {can("reports") ? (
                    <ClientCandidateAssessmentPanel
                      sharedCandidateDocumentId={candidate.documentId}
                      className="mt-4"
                    />
                  ) : null}
                  <SharedCandidateNotesPanel
                    sharedCandidateDocumentId={candidate.documentId}
                    portal="client"
                    className="mt-4"
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </PortalPanel>

      <AlertDialog open={Boolean(reopenTarget)} onOpenChange={(open) => { if (!open) setReopenTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reopen final outcome?</AlertDialogTitle>
            <AlertDialogDescription>
              {reopenTarget ? `${reopenTarget.candidateName} will return to Reviewed. The previous ${REVIEW_STATUS_LABELS[reopenTarget.reviewStatus].toLowerCase()} outcome remains in the audit history.` : "The outcome will return to Reviewed."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="candidate-reopen-reason">Reason</Label>
            <Textarea id="candidate-reopen-reason" value={reopenReason} onChange={(event) => setReopenReason(event.target.value)} maxLength={500} rows={4} aria-describedby="candidate-reopen-count" />
            <p id="candidate-reopen-count" className="text-right text-xs tabular-nums text-muted-foreground">{reopenReason.length}/500</p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!reopenTarget || reopenReason.trim().length < 3 || reviewingCandidateId === reopenTarget?.documentId}
              onClick={(event) => {
                event.preventDefault();
                if (!reopenTarget) return;
                void reopenSharedCandidateStatus(reopenTarget.documentId, reopenReason).then(() => {
                  setReopenTarget(null);
                  setReopenReason("");
                });
              }}
            >
              Reopen to Reviewed
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
