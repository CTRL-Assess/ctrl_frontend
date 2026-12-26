"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  Columns3,
  Mail,
  MessagesSquare,
  RefreshCw,
  Search,
  Share2,
  UserRoundCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";
import { getAssessmentCatalogueIcon } from "@/assessments/plugins/display";
import type {
  HiringManagerCampaignDetail,
  HiringManagerAssessmentResult,
  HiringManagerRejectionEmail,
} from "@/services/hiring-manager-portal-client.service";
import {
  RejectionEmailPanel,
  type RejectedCandidate,
} from "@/components/dashboard/hiring-manager-rejection-emails";
import { NoRecruitmentNotice } from "@/components/dashboard/no-recruitment-notice";
import { HiringManagerPageHeader } from "@/components/dashboard/hiring-manager-page-header";
import { HmErrorBanner, HmRefreshButton } from "@/components/dashboard/hiring-manager-portal-ui";
import {
  PortalEmptyState,
  PortalPanel,
  PortalStatTile,
} from "@/components/dashboard/portal/portal-ui";
import {
  HmCandidateCardSkeleton,
  PortalSkeletonRegion,
} from "@/components/dashboard/portal/portal-skeletons";
import {
  portalBadgeClass,
  portalCssHoverTooltipClass,
  portalIconWrapLgClass,
  portalInputClass,
  portalLabelClass,
  portalPanelBorderClass,
  portalPanelElevatedClass,
  portalProgressBarClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import { cn } from "@/lib/utils";
import {
  HIRING_STEP_LABELS,
  HIRING_STEPS,
  hiringStepDetail,
  type HiringStepRecord,
} from "@/lib/hiring-steps";
import { INTERVIEW_STAGES, interviewDetail, interviewStage, interviewUnderway } from "@/lib/interviews/progress";
import type { InterviewProgress } from "@/types/interview.types";
import { getHmAssessmentItemStatus } from "@/lib/assessment-result-status";
import {
  buildCompositeStackEntries,
  type CompositeStackEntry,
} from "@/lib/hiring-manager/campaign-stack-score";
import { computeWeightedCompositeScore } from "@/lib/hiring-manager/composite-score";
import { findAssessmentResultForStackEntry, getAssessmentKey } from "@/lib/hiring-manager/assessment-matching";
import { getCandidateAssessmentProgress } from "@/lib/hiring-manager/session-completion";
import {
  compareHref,
  compareSelectionBlocker,
  MAX_COMPARE,
  type CompareSelection,
} from "@/lib/hiring-manager/candidate-comparison";

type CandidateRow = {
  id: string;
  candidateSessionId: string;
  name: string;
  email?: string;
  status?: string;
  campaignId: string;
  campaignName: string;
  role: string;
  sessionName: string;
  progress: "completed" | "in_progress" | "not_started";
  completedAssessments: number;
  totalAssessments: number;
  completion: number;
  results: HiringManagerAssessmentResult[];
  assessmentStack: string[];
  overallScore: number | null;
  stackEntries: CompositeStackEntry[];
  hmDecision: "pending" | "approved" | "rejected";
  rejectionEmail: HiringManagerRejectionEmail | null;
  /** Null unless they were passed on to recruitment. */
  hiring: HiringStepRecord | null;
  /** Null until they're sent to interview. */
  interview: InterviewProgress | null;
};

function buildCandidateRows(campaigns: HiringManagerCampaignDetail[]): CandidateRow[] {
  const rows: CandidateRow[] = [];

  for (const campaign of campaigns) {
    for (const candidate of campaign.joinedCandidates) {
      const campaignId = candidate.campaignId ?? campaign.id;
      const results = candidate.results ?? [];
      const assessmentCount = Math.max(
        candidate.assessmentStack?.length ?? campaign.assessmentStack.length,
        results.length,
        1
      );
      const {
        completed: completedAssessments,
        total: totalAssessments,
      } = getCandidateAssessmentProgress({ results }, assessmentCount);
      const completion = Math.round((completedAssessments / totalAssessments) * 100);
      const progress =
        completedAssessments >= totalAssessments
          ? "completed"
          : completedAssessments > 0
            ? "in_progress"
            : "not_started";

      const expectedAssessments = candidate.assessmentStack ?? campaign.assessmentStack ?? [];
      const stackEntries = buildCompositeStackEntries({
        assessmentStack: expectedAssessments,
        assessmentSettings: campaign.assessmentSettings,
        resolvedStackSummary: campaign.resolvedStackSummary,
      });
      const overallScore = computeWeightedCompositeScore(stackEntries, results);

      rows.push({
        id: candidate.id,
        candidateSessionId: candidate.id,
        name: candidate.name,
        email: candidate.email,
        status: candidate.status,
        campaignId,
        campaignName: candidate.campaignName ?? campaign.name,
        role: campaign.role,
        sessionName: candidate.sessionName ?? "Session",
        progress,
        completedAssessments,
        totalAssessments,
        completion,
        results,
        assessmentStack: expectedAssessments,
        overallScore,
        stackEntries,
        hmDecision: candidate.hmDecision ?? "pending",
        interview: candidate.interview ?? null,
        rejectionEmail: candidate.rejectionEmail ?? null,
        hiring: candidate.hiring ?? null,
      });
    }
  }

  return rows.sort((a, b) =>
    `${a.campaignName}${a.sessionName}${a.name}`.localeCompare(
      `${b.campaignName}${b.sessionName}${b.name}`
    )
  );
}

function uniqueOptions(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

function progressLabel(progress: CandidateRow["progress"]) {
  switch (progress) {
    case "completed":
      return "Completed";
    case "in_progress":
      return "In progress";
    case "not_started":
    default:
      return "Not started";
  }
}

function hmDecisionLabel(decision: CandidateRow["hmDecision"]) {
  if (decision === "approved") return "Passed on by the hiring manager";
  if (decision === "rejected") return "Rejected by the hiring manager";
  return "Waiting for the hiring manager";
}

/** It's up to the hiring manager now, not the candidate or the assessors. */
const needsDecision = ({ progress, hmDecision, interview }: CandidateRow) =>
  progress === "completed" && hmDecision === "pending" && !interviewUnderway(interview);

const notToldYet = (candidate: CandidateRow) =>
  candidate.hmDecision === "rejected" && !candidate.rejectionEmail;

/** Whether a rejected candidate knows, with a way to tell them if not. */
function RejectionEmailStatus({ email, onSend, onRetry }: { email: CandidateRow["rejectionEmail"]; onSend: () => void; onRetry: () => Promise<void> }) {
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  if (!email) {
    return (
      <>
        <p className="mt-0.5 text-xs text-muted-foreground">Not told yet</p>
        <Button variant="outline" size="sm" className="mt-2 min-h-11 gap-2" onClick={onSend}>
          <Mail className="h-4 w-4" aria-hidden="true" />
          Email candidate
        </Button>
      </>
    );
  }
  if (email.status === "failed") {
    return (
      <>
        <p className="mt-0.5 text-xs text-destructive">The email couldn&apos;t be delivered.</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-2 min-h-11 gap-2"
          disabled={retrying}
          onClick={async () => {
            setRetrying(true);
            setRetryError(null);
            try {
              await onRetry();
            } catch (error) {
              setRetryError(error instanceof Error ? error.message : "The email could not be sent again.");
            } finally {
              setRetrying(false);
            }
          }}
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
          {retrying ? "Sending…" : "Try again"}
        </Button>
        {retryError ? <p role="alert" className="mt-1 text-xs text-destructive">{retryError}</p> : null}
      </>
    );
  }
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Europe/London" });
  return <p className="mt-0.5 text-xs text-muted-foreground">Emailed {date.format(new Date(email.sentAt))}</p>;
}

export function HiringManagerCandidatesView() {
  const { campaignDetails: campaigns, error, hasRecruitment, interviewsOn, lastRefreshAt, loading, loadOverview } =
    useHiringManagerPortal();
  const [isForceRefreshing, setIsForceRefreshing] = useState(false);
  const [campaignFilter, setCampaignFilter] = useState("all");
  const [sessionFilter, setSessionFilter] = useState("all");
  const [progressFilter, setProgressFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState("all");
  const [interviewFilter, setInterviewFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  /** Who is ticked when the email panel opens. Null while it's closed. */
  const [emailing, setEmailing] = useState<string[] | null>(null);
  const router = useRouter();
  // Kept across filter changes so an HM can tick candidates from several searches.
  const [compareSelection, setCompareSelection] = useState<CompareSelection[]>([]);
  const compareBlocker = compareSelectionBlocker(compareSelection);
  const toggleCompare = (candidate: CandidateRow, checked: boolean) =>
    setCompareSelection((current) =>
      checked
        ? current.some((item) => item.candidateSessionId === candidate.candidateSessionId)
          ? current
          : [...current, { candidateSessionId: candidate.candidateSessionId, campaignId: candidate.campaignId }]
        : current.filter((item) => item.candidateSessionId !== candidate.candidateSessionId),
    );

  const handleRefresh = async () => {
    const startTime = Date.now();
    setIsForceRefreshing(true);
    try {
      await loadOverview(true);
    } finally {
      const elapsedTime = Date.now() - startTime;
      const minSpin = 800;
      if (elapsedTime < minSpin) {
        await new Promise((resolve) => setTimeout(resolve, minSpin - elapsedTime));
      }
      setIsForceRefreshing(false);
    }
  };

  const isRefreshing = loading || isForceRefreshing;

  const candidates = useMemo(() => buildCandidateRows(campaigns), [campaigns]);
  const campaignOptions = useMemo(
    () => uniqueOptions(candidates.map((candidate) => candidate.campaignName)),
    [candidates]
  );
  const sessionOptions = useMemo(
    () =>
      uniqueOptions(
        candidates
          .filter((candidate) => campaignFilter === "all" || candidate.campaignName === campaignFilter)
          .map((candidate) => candidate.sessionName)
      ),
    [campaignFilter, candidates]
  );
  const filteredCandidates = useMemo(
    () =>
      candidates.filter((candidate) => {
        const matchesCampaign = campaignFilter === "all" || candidate.campaignName === campaignFilter;
        const matchesSession = sessionFilter === "all" || candidate.sessionName === sessionFilter;
        const matchesProgress = progressFilter === "all" || candidate.progress === progressFilter;
        const matchesOutcome = outcomeFilter === "all" ||
          (outcomeFilter === "not_told"
            ? notToldYet(candidate)
            : outcomeFilter === "not_passed_on" ? candidate.hiring === null : candidate.hiring?.step === outcomeFilter);
        const matchesInterview = interviewFilter === "all" || interviewStage(candidate.interview) === interviewFilter;
        const matchesSearch = !searchQuery.trim() ||
          candidate.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (candidate.email ?? "").toLowerCase().includes(searchQuery.toLowerCase());
        return matchesCampaign && matchesSession && matchesProgress && matchesOutcome && matchesInterview && matchesSearch;
      }),
    [campaignFilter, candidates, interviewFilter, outcomeFilter, progressFilter, sessionFilter, searchQuery]
  );

  const notTold: RejectedCandidate[] = useMemo(
    () =>
      candidates.filter(notToldYet).map(({ id, name, campaignName, role }) => ({ id, name, campaign: campaignName, role })),
    [candidates],
  );

  const resetFilters = () => {
    setCampaignFilter("all");
    setSessionFilter("all");
    setProgressFilter("all");
    setOutcomeFilter("all");
    setInterviewFilter("all");
    setSearchQuery("");
  };

  const stats = useMemo(() => {
    let awaitingDecision = 0;
    let passedOn = 0;
    let hired = 0;

    for (const c of candidates) {
      if (needsDecision(c)) awaitingDecision++;
      if (c.hiring) passedOn++;
      if (c.hiring?.step === "hired") hired++;
    }

    return {
      total: candidates.length,
      awaitingDecision,
      passedOn,
      hired,
    };
  }, [candidates]);

  return (
    <div className="max-w-7xl space-y-6">
      <HiringManagerPageHeader
        eyebrow="Candidates"
        title="Candidates"
        description="Everyone who has joined your active campaigns, with their progress and reports."
        icon={Users}
      />

      {error ? <HmErrorBanner>{error}</HmErrorBanner> : null}
      {hasRecruitment === false && stats.passedOn > 0 ? <NoRecruitmentNotice /> : null}

      {/* Stats Summary Widget Row */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        <PortalStatTile
          label="Candidates"
          value={stats.total}
          detail="in your campaigns"
          icon={Users}
        />
        <PortalStatTile
          label="Waiting for your decision"
          value={stats.awaitingDecision}
          detail={interviewsOn ? "to interview, pass on or reject" : "with all assessments finished"}
          icon={UserRoundCheck}
        />
        <PortalStatTile
          label="Passed on"
          value={stats.passedOn}
          detail="passed on to recruitment"
          icon={Share2}
        />
        <PortalStatTile
          label="Hired"
          value={stats.hired}
          detail="marked as hired by recruitment"
          icon={BriefcaseBusiness}
        />
      </div>

      {notTold.length > 0 && (
        <PortalPanel className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                {notTold.length} rejected {notTold.length === 1 ? "candidate hasn't" : "candidates haven't"} been told yet
              </p>
              <p className="text-xs text-muted-foreground">Rejecting doesn&apos;t email anyone. Send the emails when you&apos;re ready.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:shrink-0">
            <Button variant="ghost" className="min-h-11" onClick={() => { resetFilters(); setOutcomeFilter("not_told"); }}>
              Show {notTold.length === 1 ? "candidate" : "candidates"}
            </Button>
            <Button className="min-h-11" onClick={() => setEmailing(notTold.length === 1 ? [notTold[0]!.id] : [])}>
              {notTold.length === 1 ? "Email candidate" : "Choose who to email"}
            </Button>
          </div>
        </PortalPanel>
      )}

      {/* Unified Search & Filters Card */}
      <PortalPanel className="space-y-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-end">
            {/* Search Input */}
            <div className="flex-1 space-y-2">
              <label htmlFor="hm-candidate-search" className={portalLabelClass}>Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <input
                  id="hm-candidate-search"
                  type="text"
                  name="candidate-search"
                  autoComplete="off"
                  placeholder="Search by name or email…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={cn(portalInputClass, "h-10 w-full pl-9 pr-4 text-sm text-foreground placeholder:text-muted-foreground")}
                />
              </div>
            </div>

            {/* Select Filters */}
            <div className={cn("grid gap-3 sm:grid-cols-2 flex-[2] md:flex-[3]", interviewsOn ? "xl:grid-cols-5" : "xl:grid-cols-4")}>
              <FilterSelect
                label="Campaign"
                allLabel="All campaigns"
                value={campaignFilter}
                onChange={(value) => {
                  setCampaignFilter(value);
                  setSessionFilter("all");
                }}
                options={campaignOptions}
              />
              <FilterSelect
                label="Outcome"
                allLabel="All outcomes"
                value={outcomeFilter}
                onChange={setOutcomeFilter}
                options={[
                  { label: "Rejected, not told yet", value: "not_told" },
                  { label: "Not passed on", value: "not_passed_on" },
                  ...HIRING_STEPS.map((step) => ({ label: HIRING_STEP_LABELS[step], value: step })),
                ]}
              />
              {interviewsOn ? (
                <FilterSelect
                  label="Interview"
                  allLabel="All interviews"
                  value={interviewFilter}
                  onChange={setInterviewFilter}
                  options={Object.entries(INTERVIEW_STAGES).map(([value, label]) => ({ label, value }))}
                />
              ) : null}
              <FilterSelect
                label="Session"
                allLabel="All sessions"
                value={sessionFilter}
                onChange={setSessionFilter}
                options={sessionOptions}
              />
              <FilterSelect
                label="Progress"
                allLabel="All progress"
                value={progressFilter}
                onChange={setProgressFilter}
                options={[
                  { label: "Completed", value: "completed" },
                  { label: "In progress", value: "in_progress" },
                  { label: "Not started", value: "not_started" },
                ]}
              />
            </div>
          </div>

          {/* Active Filters Summary */}
          {(campaignFilter !== "all" || sessionFilter !== "all" || progressFilter !== "all" || outcomeFilter !== "all" || interviewFilter !== "all" || searchQuery !== "") && (
            <div className="flex items-center justify-between border-t border-border/60 pt-3">
              <p className="text-xs text-muted-foreground">
                Showing {filteredCandidates.length} of {candidates.length} candidates
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-8 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                Clear filters
              </Button>
            </div>
          )}
        </PortalPanel>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-muted-foreground">
          {lastRefreshAt
            ? `Updated at ${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(lastRefreshAt))}`
            : "Not refreshed yet"}
        </p>
        <HmRefreshButton onClick={() => void handleRefresh()} loading={isRefreshing} />
      </div>

      {/* Candidate List Container */}
      <div className="grid gap-4">
        {loading && lastRefreshAt === null && campaigns.length === 0 ? (
          <PortalSkeletonRegion label="Loading candidates…" className="grid gap-4">
            <HmCandidateCardSkeleton />
            <HmCandidateCardSkeleton />
            <HmCandidateCardSkeleton />
          </PortalSkeletonRegion>
        ) : filteredCandidates.length === 0 ? (
          <PortalEmptyState
            icon={Users}
            title={candidates.length === 0 ? "No candidates yet" : "No matches"}
            description={
              candidates.length === 0
                ? "Candidates show here once they join a session."
                : "Change the filters or clear your search."
            }
          />
        ) : (
          filteredCandidates.map((candidate) => (
            <PortalPanel
              key={`${candidate.campaignId}-${candidate.candidateSessionId}`}
              className="space-y-5"
            >
                {/* Top Section: Avatar, Meta Info, and Actions */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <label className="-m-2 flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center p-2">
                      <Checkbox
                        checked={compareSelection.some((item) => item.candidateSessionId === candidate.candidateSessionId)}
                        onCheckedChange={(checked) => toggleCompare(candidate, checked === true)}
                        aria-label={`Select ${candidate.name} to compare`}
                        className="h-5 w-5"
                      />
                    </label>
                    <div className={cn(portalIconWrapLgClass, "rounded-xl text-sm font-black uppercase")}>
                      {candidate.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-foreground tracking-tight leading-snug">
                          {candidate.name}
                        </h2>
                        <Badge className={cn(portalBadgeClass, "pointer-events-none border-none text-[10px] font-semibold")}>
                          {progressLabel(candidate.progress)}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 break-all font-medium">
                        {candidate.email || "No email address"}
                      </p>
                      <p className={cn(portalLabelClass, "mt-1 text-[10px]")}>
                        {candidate.campaignName} · {candidate.sessionName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-5 sm:justify-end shrink-0">
                    {/* Completion stats */}
                    <div className="text-right border-r border-border/60 pr-4">
                      <p className={cn(portalLabelClass, "text-[10px]")}>Completed</p>
                      <p className="text-sm font-extrabold text-foreground tabular-nums">
                        {candidate.completedAssessments}/{candidate.totalAssessments} Done
                      </p>
                    </div>

                    <Button
                      variant="outline"
                      className={cn(
                        portalInputClass,
                        "group h-9 rounded-xl bg-background/50 px-4 text-xs font-semibold text-foreground transition-colors hover:!bg-muted hover:!text-foreground hover:border-primary/30"
                      )}
                      asChild
                    >
                      <Link href={`/hiring-manager-dashboard/candidates/${candidate.candidateSessionId}/?campaignId=${candidate.campaignId}&candidateSessionId=${candidate.candidateSessionId}`}>
                        View report
                        <ArrowRight className="ml-1.5 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </Button>
                  </div>
                </div>

                <ol className={cn("grid gap-2 border-t border-border pt-4", interviewsOn ? "sm:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3")} aria-label="Where this candidate is">
                  <li className="flex min-w-0 items-start gap-3 rounded-md bg-muted/40 p-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Assessment</p><p className="mt-0.5 text-sm font-medium text-foreground">{progressLabel(candidate.progress)}</p></div>
                  </li>
                  {interviewsOn ? (
                    <li className="flex min-w-0 items-start gap-3 rounded-md bg-muted/40 p-3">
                      <MessagesSquare className={cn("mt-0.5 h-4 w-4 shrink-0", candidate.interview ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
                      <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Interview</p><p className="mt-0.5 text-sm font-medium text-foreground">{INTERVIEW_STAGES[interviewStage(candidate.interview)]}</p>
                        {interviewDetail(candidate.interview) ? <p className="mt-0.5 text-xs text-muted-foreground">{interviewDetail(candidate.interview)}</p> : null}
                      </div>
                    </li>
                  ) : null}
                  <li className="flex min-w-0 items-start gap-3 rounded-md bg-muted/40 p-3">
                    {candidate.hmDecision === "rejected" ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" /> : <UserRoundCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                    <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hiring manager</p><p className="mt-0.5 text-sm font-medium text-foreground">{hmDecisionLabel(candidate.hmDecision)}</p>
                      {candidate.hmDecision === "rejected" && (
                        <RejectionEmailStatus
                          email={candidate.rejectionEmail}
                          onSend={() => setEmailing([candidate.id])}
                          onRetry={async () => {
                            await HiringManagerPortalClientService.retryRejectionEmail(candidate.id);
                            await loadOverview(true);
                          }}
                        />
                      )}
                    </div>
                  </li>
                  <li className="flex min-w-0 items-start gap-3 rounded-md bg-muted/40 p-3">
                    {candidate.hiring?.step === "hired" ? <BriefcaseBusiness className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : candidate.hiring?.step === "not_proceeding" ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" /> : <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recruitment</p><p className="mt-0.5 text-sm font-medium text-foreground">{!candidate.hiring ? "Not passed on" : candidate.hiring.step === "passed_on" ? "Not picked up yet" : HIRING_STEP_LABELS[candidate.hiring.step]}</p>
                      {candidate.hiring && candidate.hiring.step !== "passed_on" && (
                        <p className="mt-0.5 break-words text-xs text-muted-foreground">{hiringStepDetail(candidate.hiring)}</p>
                      )}
                    </div>
                  </li>
                </ol>

                {/* Redesigned Performance breakdown segment tracks */}
                <div className="space-y-4 border-t border-border/60 pt-4">
                  {/* Overall Weighted Score Bar — shown first */}
                  {candidate.completedAssessments > 0 && candidate.overallScore !== null && (
                    <div className="relative group space-y-2">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">Overall weighted score</span>
                        <span className="font-extrabold text-primary tabular-nums">
                          {candidate.overallScore}%
                        </span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full border border-border/60 bg-muted">
                        <div
                          className={portalProgressBarClass}
                          style={{ width: `${candidate.overallScore}%` }}
                        />
                      </div>

                      {/* Tooltip with weighted score breakdown */}
                      <div className={cn(portalCssHoverTooltipClass, "w-64")}>
                        <p className="mb-2 text-sm font-semibold text-foreground">Weighted score breakdown</p>
                        <div className="space-y-1.5">
                          {candidate.stackEntries.map((entry) => {
                            const result = findAssessmentResultForStackEntry(entry, candidate.results);
                            const itemStatus = getHmAssessmentItemStatus(result);
                            const isCompleted = itemStatus === "completed";
                            const isAbandoned = itemStatus === "abandoned";
                            const score = result?.numericScore ?? 0;
                            const contribution = isCompleted
                              ? parseFloat(((score * entry.weight) / 100).toFixed(1))
                              : 0;

                            return (
                              <div key={entry.displayName} className="flex justify-between items-center text-xs">
                                <div className="flex flex-col min-w-0">
                                  <span className="break-words font-medium text-foreground">{entry.displayName}</span>
                                  <span className="text-[0.625rem] font-semibold text-muted-foreground">Weight: {entry.weight}%</span>
                                </div>
                                <div className="text-right pl-2 shrink-0">
                                  <span className="font-semibold text-foreground">
                                    {isAbandoned ? "Abandoned" : isCompleted ? `${score}%` : "Pending"}
                                  </span>
                                  {isCompleted && (
                                    <span className="ml-1.5 text-[0.625rem] font-bold text-primary">(+{contribution}%)</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          <div className="mt-1.5 flex items-center justify-between border-t border-border/60 pt-1.5 text-xs font-bold text-foreground">
                            <span>Total weighted score</span>
                            <span className="text-primary">{candidate.overallScore}%</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Segmented per-assessment scores bar — shown second */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-medium">Scores by assessment</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        Point to a bar to see its score
                      </span>
                    </div>
                    <div className="h-3 w-full flex gap-1.5 overflow-visible">
                      {(() => {
                        const expectedAssessments = candidate.stackEntries;
                        return expectedAssessments.map((entry, idx) => {
                          const stackName = entry.displayName;
                          const matchedResult = findAssessmentResultForStackEntry(entry, candidate.results);
                          const itemStatus = getHmAssessmentItemStatus(matchedResult);
                          const isCompleted = itemStatus === "completed";
                          const isAbandoned = itemStatus === "abandoned";
                          const scoreValue = matchedResult?.numericScore ?? 0;
                          const key = getAssessmentKey(stackName, matchedResult);

                          const colorClass = isAbandoned ? "bg-warning" : "bg-primary";

                          // Tooltip metrics content
                          let metricsContent = null;
                          if (isCompleted && matchedResult) {
                            const rawFlag = matchedResult.metrics?.criticalFlagCount;
                            const flagCount =
                              typeof rawFlag === "number"
                                ? rawFlag
                                : Array.isArray(matchedResult.metrics?.criticalFlags)
                                  ? matchedResult.metrics.criticalFlags.length
                                  : null;
                            if (key === "typing") {
                              const wpm = Number(
                                matchedResult.wpm ?? matchedResult.metrics?.wpm ?? 0,
                              );
                              const accuracy = Number(
                                matchedResult.accuracy ?? matchedResult.metrics?.accuracy ?? 0,
                              );
                              metricsContent = (
                                <span>
                                  {wpm} WPM · {Math.round(accuracy)}% accuracy
                                </span>
                              );
                            } else if (key === "prioritisation" && matchedResult.metrics) {
                              const m = matchedResult.metrics as Record<string, unknown>;
                              metricsContent = (
                                <span>High: {Math.round(Number(m.highPriorityAccuracy ?? 0))}% · Mid: {Math.round(Number(m.mediumPriorityAccuracy ?? 0))}% · Low: {Math.round(Number(m.lowPriorityAccuracy ?? 0))}%</span>
                              );
                            } else if (key === "situational-judgement" && matchedResult.metrics) {
                              const m = matchedResult.metrics as Record<string, unknown>;
                              metricsContent = (
                                <span>Flags: {Number(m.materialRiskFlagCount ?? flagCount ?? 0)}</span>
                              );
                            } else if (key === "call-simulation") {
                              metricsContent = (
                                <span>
                                  Score: {scoreValue}%
                                  {flagCount != null ? ` · Flags: ${flagCount}` : ""}
                                </span>
                              );
                            } else if (flagCount != null) {
                              metricsContent = <span>Critical flags: {flagCount}</span>;
                            }
                          }

                          return (
                            <div
                              key={`${stackName}-${idx}`}
                              className={cn(
                                "relative group flex-1 h-full overflow-visible rounded-full border bg-muted/30",
                                portalPanelBorderClass
                              )}
                            >
                              {/* Inner filled score bar */}
                              <div
                                className={`h-full ${colorClass} rounded-full transition-[width] duration-500`}
                                style={{ width: `${isAbandoned ? 100 : isCompleted ? scoreValue : 0}%` }}
                              />
                                              {/* Tooltip */}
                              <div className={cn(portalCssHoverTooltipClass, "w-56")}>
                                <p className="mb-1 text-sm font-semibold text-foreground">{stackName}</p>
                                {isAbandoned ? (
                                  <p className="text-xs italic text-warning">
                                    Abandoned. Contact the candidate to find out what happened.
                                  </p>
                                ) : isCompleted && matchedResult ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-medium text-muted-foreground">Assessment score</span>
                                      <span className="font-extrabold text-foreground">{scoreValue}%</span>
                                    </div>
                                    {metricsContent && (
                                      <div className="mt-1 border-t border-border/60 pt-1 text-xs font-semibold text-foreground">
                                        {metricsContent}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <p className="text-xs italic text-warning">Not finished yet</p>
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>

            </PortalPanel>
          ))
        )}
      </div>

      {emailing && (
        <RejectionEmailPanel
          candidates={notTold}
          initialIds={emailing}
          onClose={() => setEmailing(null)}
          onSent={() => void loadOverview(true)}
        />
      )}

      {compareSelection.length > 0 && (
        <div
          role="region"
          aria-label="Compare candidates"
          className={cn(
            portalPanelElevatedClass,
            "sticky bottom-4 z-20 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
          )}
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {compareSelection.length} selected
              <span className="font-normal text-muted-foreground"> · up to {MAX_COMPARE} from one campaign</span>
            </p>
            <p id="hm-compare-reason" aria-live="polite" className="text-xs text-muted-foreground">
              {compareBlocker ?? "Ready to compare."}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" className="min-h-11" onClick={() => setCompareSelection([])}>
              Clear
            </Button>
            <Button
              className="min-h-11"
              disabled={compareBlocker !== null}
              aria-describedby="hm-compare-reason"
              onClick={() => router.push(compareHref(compareSelection.map((item) => item.candidateSessionId)))}
            >
              <Columns3 className="mr-2 h-4 w-4" aria-hidden="true" />
              Compare
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  allLabel,
  value,
  onChange,
  options,
}: {
  label: string;
  allLabel: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<string | { label: string; value: string }>;
}) {
  return (
    <div className="space-y-2">
      <p className={portalLabelClass}>{label}</p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className={cn(portalInputClass, "h-10 text-foreground transition-colors hover:bg-muted hover:text-foreground")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{allLabel}</SelectItem>
          {options.map((option) => {
            const item = typeof option === "string" ? { label: option, value: option } : option;
            return (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
}
