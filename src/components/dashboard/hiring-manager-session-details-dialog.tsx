"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  UserMinus,
  MoreVertical,
  CalendarClock,
  Globe,
  Building,
  Users,
  ChevronDown,
  ChevronUp,
  Eye,
  LockOpen,
  RefreshCw,
  Trash2,
  BarChart3,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getStatusTone } from "@/components/dashboard/hiring-manager-dashboard-data";
import {
  areAllSessionCandidatesComplete,
  getCandidateAssessmentProgress,
} from "@/lib/hiring-manager/session-completion";
import {
  portalBadgeClass,
  portalIconWrapClass,
  portalIconWrapLgClass,
  portalLabelClass,
  portalPanelBorderClass,
  portalPanelElevatedClass,
  portalPanelNestedClass,
  portalProgressBarClass,
  portalStatTileClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import { cn } from "@/lib/utils";
import { getHmAssessmentItemStatus, isAbandonedAssessmentResult } from "@/lib/assessment-result-status";
import { isSameAssessment } from "@/lib/hiring-manager/assessment-matching";
import { CandidateEmailInvitesPanel } from "@/components/dashboard/candidate-email-invites-panel";
import { SessionAccessShare } from "@/components/dashboard/session-access-share";
import { HiringManagerCandidateReport } from "@/components/dashboard/hiring-manager-candidate-report";
import { AssessmentOverallScoreCell } from "@/components/dashboard/assessment-overall-score-cell";
import {
  PortalDetailHeader,
} from "@/components/dashboard/portal/portal-dialog-ui";
import { PortalSidePanel } from "@/components/dashboard/portal/portal-workspace-ui";
import {
  formatInviteStatusLabel,
  isCandidateJoined,
} from "@/lib/hiring-manager/resolve-candidate-display-name";
import { getHmSessionDisplayName } from "@/lib/hiring-manager/session-display";
import type { HiringManagerSessionListItem } from "@/services/hiring-manager-portal-client.service";
import type { HiringManagerResolvedStackSummary } from "@/types/hiring-manager.types";

type SessionCandidate = HiringManagerSessionListItem["candidates"][number];

export type ResultsDialogState = {
  candidateId: string;
  campaignId: string;
  candidateSessionId: string;
  candidateName: string;
  candidateEmail?: string;
  role?: string;
  campaignName?: string;
};

type HiringManagerSessionDetailsDialogProps = {
  session: HiringManagerSessionListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout?: "dialog" | "page";
  campaignName?: string;
  campaignRole?: string;
  campaignId?: string;
  expectedAssessmentCount?: number;
  removingCandidateId?: string | null;
  onKickCandidate?: (sessionId: string, candidateId: string) => void;
  onOpenResults?: (candidate: SessionCandidate) => void;
  assessmentStack?: string[];
  assessmentSettings?: Record<string, unknown> | null;
  resolvedStackSummary?: HiringManagerResolvedStackSummary | null;
  onUnlockCandidate?: (candidateSessionId: string) => void;
  unlockingCandidateId?: string | null;
  onUpdateSessionStatus?: (sessionId: string, status: "closed") => void;
  updatingSessionId?: string | null;
  onDeleteSession?: (sessionId: string) => void;
  deletingSessionId?: string | null;
  onInvitesSent?: () => void | Promise<void>;
};

export function HiringManagerSessionDetailsDialog({
  session,
  open,
  onOpenChange,
  layout = "dialog",
  campaignName,
  campaignRole,
  campaignId,
  expectedAssessmentCount,
  removingCandidateId,
  onKickCandidate,
  onOpenResults,
  assessmentStack,
  assessmentSettings,
  resolvedStackSummary,
  onUnlockCandidate,
  unlockingCandidateId,
  onUpdateSessionStatus,
  updatingSessionId,
  onDeleteSession,
  deletingSessionId,
  onInvitesSent,
}: HiringManagerSessionDetailsDialogProps) {
  const [expandedCandidateId, setExpandedCandidateId] = useState<string | null>(null);
  const [resultsDialog, setResultsDialog] = useState<ResultsDialogState | null>(null);
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  useEffect(() => {
    if (!open && layout !== "page") return;
    setCurrentTime(Date.now());
    const interval = window.setInterval(() => setCurrentTime(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, [open, layout]);

  const toggleCandidateExpand = (candidateId: string) => {
    setExpandedCandidateId((current) => (current === candidateId ? null : candidateId));
  };

  const handleClose = () => {
    onOpenChange(false);
    setExpandedCandidateId(null);
  };

  const handleOpenResults = (candidate: SessionCandidate) => {
    if (onOpenResults) {
      onOpenResults(candidate);
      return;
    }
    setResultsDialog({
      candidateId: candidate.id,
      campaignId: campaignId ?? "",
      candidateSessionId: candidate.id,
      candidateName: candidate.name,
      candidateEmail: candidate.email,
      role: campaignRole,
      campaignName,
    });
  };

  const workspace = session ? (
    <HiringManagerSessionWorkspace
      session={session}
      layout={layout}
      campaignName={campaignName}
      campaignId={campaignId}
      expectedAssessmentCount={expectedAssessmentCount}
      removingCandidateId={removingCandidateId}
      onKickCandidate={onKickCandidate}
      assessmentStack={assessmentStack}
      assessmentSettings={assessmentSettings}
      resolvedStackSummary={resolvedStackSummary}
      onUnlockCandidate={onUnlockCandidate}
      unlockingCandidateId={unlockingCandidateId}
      onUpdateSessionStatus={onUpdateSessionStatus}
      updatingSessionId={updatingSessionId}
      onDeleteSession={onDeleteSession}
      deletingSessionId={deletingSessionId}
      onInvitesSent={onInvitesSent}
      onClose={handleClose}
      onOpenResults={handleOpenResults}
      expandedCandidateId={expandedCandidateId}
      toggleCandidateExpand={toggleCandidateExpand}
      currentTime={currentTime}
    />
  ) : null;

  if (layout === "page") {
    return workspace;
  }

  return (
    <>
      <PortalSidePanel
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) handleClose();
        }}
        title={session ? getHmSessionDisplayName(session) : "Session"}
        header={null}
        width="xl"
        contentClassName="[&>button]:hidden"
        bodyClassName="flex flex-col overflow-hidden p-0"
      >
        {workspace}
      </PortalSidePanel>

      <CandidateResultsDialog
        resultsDialog={resultsDialog}
        onClose={() => setResultsDialog(null)}
      />
    </>
  );
}

type HiringManagerSessionWorkspaceProps = {
  session: HiringManagerSessionListItem;
  layout: "dialog" | "page";
  campaignName?: string;
  campaignId?: string;
  expectedAssessmentCount?: number;
  removingCandidateId?: string | null;
  onKickCandidate?: (sessionId: string, candidateId: string) => void;
  assessmentStack?: string[];
  assessmentSettings?: Record<string, unknown> | null;
  resolvedStackSummary?: HiringManagerResolvedStackSummary | null;
  onUnlockCandidate?: (candidateSessionId: string) => void;
  unlockingCandidateId?: string | null;
  onUpdateSessionStatus?: (sessionId: string, status: "closed") => void;
  updatingSessionId?: string | null;
  onDeleteSession?: (sessionId: string) => void;
  deletingSessionId?: string | null;
  onInvitesSent?: () => void | Promise<void>;
  onClose: () => void;
  onOpenResults: (candidate: SessionCandidate) => void;
  expandedCandidateId: string | null;
  toggleCandidateExpand: (candidateId: string) => void;
  currentTime: number;
};

function HiringManagerSessionWorkspace({
  session,
  layout,
  campaignName,
  campaignId,
  expectedAssessmentCount,
  removingCandidateId,
  onKickCandidate,
  assessmentStack,
  assessmentSettings,
  resolvedStackSummary,
  onUnlockCandidate,
  unlockingCandidateId,
  onUpdateSessionStatus,
  updatingSessionId,
  onDeleteSession,
  deletingSessionId,
  onInvitesSent,
  onClose,
  onOpenResults,
  expandedCandidateId,
  toggleCandidateExpand,
  currentTime,
}: HiringManagerSessionWorkspaceProps) {
  const isInPerson = session.type === "In-person";

  const sessionDisplayName = getHmSessionDisplayName(session);

  return (
    <>
      {layout === "dialog" ? (
      <div className="relative z-10 shrink-0 px-6 pb-5 pt-6">
        <PortalDetailHeader
          layout={layout}
          eyebrow="Session"
          title={sessionDisplayName}
          icon={CalendarClock}
          badges={
            <>
              <Badge
                className={cn(
                  "pointer-events-none rounded-md border-none px-2 py-0.5 text-[10px] font-semibold",
                  getStatusTone(session.status)
                )}
              >
                {session.status}
              </Badge>
              <Badge
                className={cn(
                  "pointer-events-none rounded-md border-none px-2 py-0.5 text-[10px] font-semibold",
                  portalBadgeClass
                )}
              >
                {session.type}
              </Badge>
            </>
          }
          metadata={
            <p className="max-w-2xl text-xs font-medium leading-5 text-muted-foreground">
              <span>{session.campaign}</span>
              <span className="mx-1.5 text-border/80">·</span>
              <span>{session.date}</span>
              {session.startsAt &&
              new Date(session.startsAt).getTime() > Date.now() &&
              session.status === "Upcoming" ? (
                <>
                  <span className="mx-1.5 text-border/80">·</span>
                  <span className={cn(portalBadgeClass, "inline-flex px-1.5 py-0 text-[10px] font-semibold normal-case tracking-normal")}>
                    Scheduled
                  </span>
                </>
              ) : null}
              <span className="mx-1.5 text-border/80">·</span>
              <span className="break-words">{session.location}</span>
            </p>
          }
          onClose={onClose}
          closeLabel="Close session details"
          actions={
            <>
              {session.candidateCount === 0 && onDeleteSession ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={deletingSessionId === session.id}
                  onClick={() => onDeleteSession(session.id)}
                  className="h-9 rounded-lg border-destructive/20 bg-destructive/10 px-3.5 text-xs font-semibold text-destructive hover:bg-destructive/20 hover:text-destructive disabled:opacity-50"
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  {deletingSessionId === session.id ? "Deleting…" : "Delete session"}
                </Button>
              ) : null}
              {session.status === "Live" &&
              session.candidateCount > 0 &&
              onUpdateSessionStatus ? (
                (() => {
                  const allCandidatesComplete = areAllSessionCandidatesComplete(
                    session.candidates,
                    expectedAssessmentCount
                  );
                  const incompleteCandidateCount = session.candidates.filter((candidate) => {
                    const progress = getCandidateProgress(candidate, expectedAssessmentCount);
                    return progress.completed < progress.total;
                  }).length;
                  const isClosing = updatingSessionId === session.id;

                  if (allCandidatesComplete) {
                    return (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isClosing}
                        onClick={() => onUpdateSessionStatus(session.id, "closed")}
                        className="h-9 rounded-lg border-destructive/20 bg-destructive/10 px-3.5 text-xs font-semibold text-destructive hover:bg-destructive/20 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isClosing ? "Closing…" : "Close session"}
                      </Button>
                    );
                  }

                  const closeRequirementId = `close-session-requirement-${session.id}`;

                  return (
                    <div className="flex max-w-xs flex-col items-end gap-1.5 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled
                        aria-describedby={closeRequirementId}
                        className="h-9 rounded-lg border-destructive/20 bg-destructive/10 px-3.5 text-xs font-semibold text-destructive disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Close session
                      </Button>
                      <p id={closeRequirementId} className="text-xs leading-snug text-muted-foreground">
                        You can close it once everyone has finished. {incompleteCandidateCount}{" "}
                        {incompleteCandidateCount === 1 ? "candidate still to go" : "candidates still to go"}.
                      </p>
                    </div>
                  );
                })()
              ) : null}
            </>
          }
        />
      </div>
      ) : (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          {session.candidateCount === 0 && onDeleteSession ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deletingSessionId === session.id}
              onClick={() => onDeleteSession(session.id)}
              className="h-10 rounded-xl border-destructive/30 text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              {deletingSessionId === session.id ? "Deleting…" : "Delete session"}
            </Button>
          ) : null}
          {session.status === "Live" &&
          session.candidateCount > 0 &&
          onUpdateSessionStatus &&
          areAllSessionCandidatesComplete(
            session.candidates,
            expectedAssessmentCount
          ) ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updatingSessionId === session.id}
              onClick={() => onUpdateSessionStatus(session.id, "closed")}
              className="h-10 rounded-xl border-destructive/30 text-destructive hover:bg-destructive/10"
            >
              {updatingSessionId === session.id ? "Closing…" : "Close session"}
            </Button>
          ) : null}
        </div>
      )}

              <div className={cn("relative z-10 space-y-6", layout === "dialog" && "flex-1 overflow-y-auto px-6 pb-6")}>
              <SessionAccessShare
                sessionId={session.id}
                accessValue={session.accessValue}
                layout="panel"
              />

              {/* Metric Cards */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className={portalStatTileClass}>
                  <div className="flex items-start justify-between gap-3">
                    <p className={portalLabelClass}>Places taken</p>
                    <span className={portalIconWrapClass} aria-hidden="true">
                      <Users className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-display text-2xl font-bold text-foreground tabular-nums">{session.candidateCount}</span>
                    <span className="text-xs font-medium text-muted-foreground">/ {session.candidateLimit} places</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted/40">
                    <div
                      className={portalProgressBarClass}
                      style={{ width: `${Math.min(100, (session.candidateCount / session.candidateLimit) * 100)}%` }}
                    />
                  </div>
                </div>

                <div className={portalStatTileClass}>
                  <div className="flex items-start justify-between gap-3">
                    <p className={portalLabelClass}>Delivery</p>
                    <span className={portalIconWrapClass} aria-hidden="true">
                      {session.location.toLowerCase().includes("zoom") || session.location.toLowerCase().includes("remote") || session.location.toLowerCase().includes("http")
                        ? <Globe className="h-4 w-4" />
                        : <Building className="h-4 w-4" />}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-foreground">
                    {session.location.toLowerCase().includes("zoom") || session.location.toLowerCase().includes("remote") || session.location.toLowerCase().includes("http")
                      ? "Remote"
                      : "In-person"}
                  </p>
                  <p className="mt-1 break-words text-[0.8125rem] leading-relaxed text-muted-foreground">{session.location}</p>
                </div>
              </div>

              <CandidateEmailInvitesPanel
                sessionId={session.id}
                deliveryMode={session.type}
                candidateCount={session.candidateCount}
                candidateLimit={session.candidateLimit}
                pendingInvites={session.pendingInvites}
                disabled={
                  session.status === "Closed"
                  || session.status === "Cancelled"
                }
                disabledReason={
                  session.status === "Closed" || session.status === "Cancelled"
                    ? "This session has ended, so you can't invite anyone."
                    : undefined
                }
                onInvitesSent={onInvitesSent}
              />

              {/* Candidates */}
              <div className="space-y-4">
                <div className={cn("flex items-center justify-between border-b pb-3", portalPanelBorderClass)}>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <span className={portalIconWrapClass} aria-hidden="true">
                      <Users className="h-4 w-4" />
                    </span>
                    Joined candidates
                  </h3>
                  <Badge
                    className={cn(
                      "pointer-events-none rounded-md border-none px-2 py-0.5 text-[10px] font-semibold",
                      portalBadgeClass
                    )}
                  >
                    {session.candidates.length}
                  </Badge>
                </div>

                {session.candidates.length === 0 ? (
                  <div className={cn(portalPanelNestedClass, "border-dashed p-6 text-center text-sm text-muted-foreground")}>
                    No candidates have joined this session yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {session.candidates.map((candidate) => {
                      const progress = getCandidateProgress(candidate, expectedAssessmentCount);
                      const isExpanded = expandedCandidateId === candidate.id;

                      const displayAssessments = (assessmentStack || []).map((stackName) => {
                        const matchedResult = (candidate.results || []).find((r) =>
                          isSameAssessment(stackName, r.assessment)
                        );
                        return matchedResult
                          ? {
                            name: stackName,
                            status: getHmAssessmentItemStatus(matchedResult),
                            result: matchedResult,
                          }
                          : { name: stackName, status: "pending" as const, result: null };
                      });

                      const finalDisplayList = displayAssessments.length > 0
                        ? displayAssessments
                        : (candidate.results || []).map((r) => ({
                          name: r.assessment,
                          status: getHmAssessmentItemStatus(r),
                          result: r,
                        }));

                      const stackForWeights = assessmentStack || finalDisplayList.map((i) => i.name);
                      const inviteLabel = formatInviteStatusLabel(candidate.inviteStatus);
                      const hasJoined = isCandidateJoined(candidate.inviteStatus);
                      const sessionStartsAtTime = session.startsAt
                        ? new Date(session.startsAt).getTime()
                        : 0;
                      const isUnlockWindowOpen =
                        !sessionStartsAtTime ||
                        Number.isNaN(sessionStartsAtTime) ||
                        currentTime >= sessionStartsAtTime;
                      const showUnlockControl =
                        isCandidateSoftLocked(candidate.status) &&
                        isInPerson &&
                        Boolean(onUnlockCandidate);

                      const initials = candidate.name
                        .split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();

                      return (
                        <div
                          key={candidate.id}
                          className={cn(
                            portalPanelElevatedClass,
                            "rounded-xl transition-colors",
                            isExpanded && "border-primary/20"
                          )}
                        >
                          {/* Row header */}
                          <div
                            className={cn(
                              "grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span className={cn(portalIconWrapLgClass, "relative text-xs font-semibold uppercase")}>
                                {hasJoined ? (
                                  <span
                                    className="pointer-events-none absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-success/25"
                                    aria-hidden="true"
                                  />
                                ) : null}
                                {initials}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-sm font-semibold leading-snug tracking-tight text-foreground">
                                    {candidate.name}
                                  </h4>
                                  {inviteLabel ? (
                                    <Badge
                                      className={cn(
                                        "pointer-events-none rounded-md border-none px-2 py-0.5 text-[10px] font-semibold capitalize",
                                        portalBadgeClass
                                      )}
                                    >
                                      {inviteLabel}
                                    </Badge>
                                  ) : null}
                                  <Badge
                                    className={cn(
                                      "pointer-events-none rounded-md border-none px-2 py-0.5 text-[10px] font-semibold",
                                      portalBadgeClass
                                    )}
                                  >
                                    {isCandidateSoftLocked(candidate.status)
                                      ? "Locked"
                                      : progress.completed >= progress.total
                                        ? "Completed"
                                        : progress.completed > 0
                                          ? "In progress"
                                          : "Not started"}
                                  </Badge>
                                </div>
                                <p className="mt-0.5 break-all text-xs font-medium text-muted-foreground">
                                  {candidate.email || "No email address"}
                                </p>
                              </div>
                            </div>

                            {/* Right: stats + actions */}
                            <div className="flex flex-wrap items-center justify-end gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <div className={cn("min-w-[130px] border-r pr-4", portalPanelBorderClass)}>
                                <div className="text-right">
                                  <p className={portalLabelClass}>Assessment status</p>
                                  <div className="mt-1 flex justify-end">
                                    <AssessmentOverallScoreCell
                                      assessmentStack={stackForWeights}
                                      results={candidate.results ?? []}
                                      assessmentSettings={assessmentSettings}
                                      resolvedStackSummary={resolvedStackSummary}
                                    />
                                  </div>
                                </div>
                              </div>

                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-lg px-4 text-xs font-semibold"
                              >
                                <Link href={`/hiring-manager-dashboard/candidates/${candidate.id}/?sessionId=${session.id}&campaignId=${campaignId ?? ""}&from=session`}>
                                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                                  {progress.completed >= progress.total ? "View results" : "View progress"}
                                </Link>
                              </Button>

                              {onKickCandidate ? (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Candidate actions for ${candidate.name}`}
                                      className="h-9 w-9 shrink-0 rounded-lg text-muted-foreground"
                                    >
                                      <MoreVertical className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      disabled={Boolean(candidate.hasStartedAssessment) || removingCandidateId === candidate.id}
                                      onClick={() => onKickCandidate(session.id, candidate.id)}
                                      className="text-destructive focus:text-destructive"
                                    >
                                      <UserMinus className="h-4 w-4" />
                                      {removingCandidateId === candidate.id ? "Removing…" : "Remove candidate"}
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              ) : null}

                              <button
                                type="button"
                                onClick={() => toggleCandidateExpand(candidate.id)}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                aria-label={isExpanded ? "Hide candidate details" : "Show candidate details"}
                              >
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </div>

                          {showUnlockControl ? (
                            <div
                              className="flex flex-col gap-4 border-t border-warning/25 bg-warning/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between"
                              role="status"
                            >
                              <div className="flex min-w-0 items-start gap-3">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning" aria-hidden="true">
                                  <LockOpen className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-foreground">
                                    Waiting in the room
                                  </p>
                                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                    {isUnlockWindowOpen
                                      ? "The candidate is ready to start. Check that they're in the room, then unlock their assessments."
                                      : "The candidate is ready. You can unlock them when the session starts."}
                                  </p>
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onUnlockCandidate?.(candidate.id);
                                }}
                                disabled={!isUnlockWindowOpen || unlockingCandidateId === candidate.id}
                                aria-label={`Unlock assessments for ${candidate.name}`}
                                className="h-11 w-full shrink-0 rounded-lg px-5 text-sm font-semibold sm:w-auto"
                              >
                                {unlockingCandidateId === candidate.id ? (
                                  <><RefreshCw className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Unlocking candidate…</>
                                ) : (
                                  <><LockOpen className="mr-2 h-4 w-4" aria-hidden="true" /> Unlock candidate</>
                                )}
                              </Button>
                            </div>
                          ) : null}

                          {/* Accordion body — segment bars */}
                          {isExpanded ? (
                            <div className={cn("space-y-3 border-t p-4", portalPanelBorderClass)}>
                              <div className="flex items-center justify-between text-sm text-muted-foreground">
                                <span className="text-xs font-medium">Assessment breakdown</span>
                                <span className="text-xs font-medium">{progress.completed}/{progress.total} completed</span>
                              </div>
                              <div className="flex h-4 w-full gap-1.5">
                                {finalDisplayList.map((item, idx) => {
                                  const isCompleted = item.status === "completed";
                                  const isSubmitted = item.status === "submitted";
                                  const isAbandoned = item.status === "abandoned";
                                  const scoreVal = item.result?.numericScore ?? 0;
                                  return (
                                    <div
                                      key={`${item.name}-${idx}`}
                                      className={cn(
                                        "relative h-full flex-1 overflow-hidden rounded-full border bg-muted/20",
                                        portalPanelBorderClass
                                      )}
                                      title={`${item.name}: ${isAbandoned ? "Abandoned" : isCompleted ? `${scoreVal}%` : isSubmitted ? "Submitted" : "Pending"}`}
                                    >
                                      <div
                                        className={cn(
                                          "h-full rounded-full transition-[width] duration-500",
                                          isAbandoned ? "bg-muted-foreground/40" : "bg-primary"
                                        )}
                                        style={{ width: `${isAbandoned ? 100 : isCompleted ? scoreVal : isSubmitted ? 100 : 0}%` }}
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                              <div className="flex gap-1.5">
                                {finalDisplayList.map((item, idx) => {
                                  const isCompleted = item.status === "completed";
                                  const isSubmitted = item.status === "submitted";
                                  const isAbandoned = item.status === "abandoned";
                                  const scoreVal = item.result?.numericScore ?? 0;
                                  return (
                                    <div key={idx} className="flex flex-1 flex-col items-center gap-0.5">
                                      <span className="w-full truncate text-center text-sm font-semibold tabular-nums text-foreground">
                                        {isAbandoned
                                          ? "Abandoned"
                                          : isCompleted
                                            ? `${scoreVal}%`
                                            : isSubmitted
                                              ? "Submitted"
                                              : "—"}
                                      </span>
                                      <span className="w-full truncate text-center text-xs font-medium leading-tight text-muted-foreground">
                                        {item.name.split(" ")[0]}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              </div>
    </>
  );
}

export function CandidateResultsDialog({
  resultsDialog,
  onClose,
}: {
  resultsDialog: ResultsDialogState | null;
  onClose: () => void;
}) {
  if (!resultsDialog) return null;
  const metadataParts = [
    resultsDialog.candidateEmail,
    resultsDialog.campaignName,
    resultsDialog.role,
  ].filter(Boolean);

  return (
    <PortalSidePanel
      open={Boolean(resultsDialog)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title={resultsDialog.candidateName}
      header={null}
      width="lg"
      contentClassName="[&>button]:hidden"
      bodyClassName="flex flex-col overflow-hidden p-0"
    >
        <div className="relative z-10 shrink-0 px-6 pb-5 pt-6">
          <PortalDetailHeader
            layout="dialog"
            eyebrow="Candidate report"
            title={resultsDialog.candidateName}
            icon={BarChart3}
            onClose={onClose}
            closeLabel="Close results"
            metadata={
              metadataParts.length > 0 ? (
                <p className="max-w-2xl text-xs font-medium leading-5 text-muted-foreground">
                  {metadataParts.map((part, index) => (
                    <span key={part}>
                      {index > 0 ? (
                        <span className="mx-1.5 text-border/80">·</span>
                      ) : null}
                      {part}
                    </span>
                  ))}
                </p>
              ) : null
            }
          />
        </div>

        <div className="relative z-10 flex-1 overflow-y-auto px-6 pb-6">
          <HiringManagerCandidateReport
            candidateId={resultsDialog.candidateId}
            candidateSessionId={resultsDialog.candidateSessionId}
            embedded
          />
        </div>
    </PortalSidePanel>
  );
}

function isCandidateSoftLocked(status?: string | null) {
  return status === "locked" || status === "soft_locked";
}

function getCandidateProgress(candidate: SessionCandidate, expectedAssessmentCount?: number) {
  const { completed, total } = getCandidateAssessmentProgress(
    candidate,
    expectedAssessmentCount
  );
  return { completed, total, percent: Math.round((completed / total) * 100) };
}
