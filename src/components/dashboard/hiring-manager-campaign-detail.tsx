"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import { Button } from "@/components/ui/button";
import {
  BriefPanel,
  BriefPanelActions,
  briefPanelMainClass,
  briefPanelQuietClass,
} from "@/components/dashboard/brief/brief-panel";
import {
  BriefBar,
  BriefCallout,
  BriefCard,
  BriefCardTitle,
  BriefLoading,
  BriefParts,
  BriefRowLink,
} from "@/components/dashboard/brief/brief-ui";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import { HiringManagerCampaignTeamPanel } from "@/components/dashboard/hiring-manager-campaign-team";
import { HiringManagerSessionCreatePanel } from "@/components/dashboard/hiring-manager-session-create-panel";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { SessionAccessShare } from "@/components/dashboard/session-access-share";
import { getAssessmentSettingsSummary } from "@/lib/hiring-manager/assessment-settings-display";
import { buildCandidateRows, notToldYet, type CandidateStage } from "@/lib/hiring-manager/candidate-rows";
import { buildCompositeStackEntries } from "@/lib/hiring-manager/campaign-stack-score";
import {
  deleteCampaignWarning,
  isArchivedCampaign,
  isLiveCampaign,
} from "@/lib/hiring-manager/campaign-status";
import { getHmSessionDisplayName } from "@/lib/hiring-manager/session-display";
import { cn } from "@/lib/utils";
import {
  HiringManagerPortalClientService,
  type HiringManagerCampaignDetail,
} from "@/services/hiring-manager-portal-client.service";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
const CAMPAIGNS = "/hiring-manager-dashboard/campaigns";
const CANDIDATES = "/hiring-manager-dashboard/candidates";
const STAGES: readonly { id: CandidateStage; label: string }[] = [
  { id: "not_started", label: "Not started" },
  { id: "doing", label: "Doing assessments" },
  { id: "decide", label: "To decide" },
  { id: "interview", label: "Interviews" },
  { id: "passed", label: "Passed on" },
  { id: "rejected", label: "Rejected" },
];
/** Older links name a tab. The page is one list now, so they go to the part. */
const PARTS: Record<string, string> = { candidates: "candidates", sessions: "sessions", assessments: "score" };

function getAssessmentVersion(
  assessment: string,
  campaign: HiringManagerCampaignDetail
) {
  const normalizedAssessment = assessment.toLowerCase().replace(/[\s-]/g, "");
  return getAssessmentSettingsSummary(campaign.assessmentSettings).find((item) => {
    const normalizedKey = item.key.toLowerCase().replace(/[\s-]/g, "");
    return (
      normalizedKey.includes(normalizedAssessment) ||
      normalizedAssessment.includes(normalizedKey)
    );
  });
}

export function HiringManagerCampaignDetailView({
  campaignId,
}: {
  campaignId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [campaign, setCampaign] = useState<HiringManagerCampaignDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGoingLive, setIsGoingLive] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isCreateSessionOpen, setIsCreateSessionOpen] = useState(false);

  const loadCampaign = useCallback(
    async (force = false) => {
      if (!force) setIsLoading(true);
      setError(null);
      try {
        setCampaign(await HiringManagerPortalClientService.getCampaignDetail(campaignId, { force }));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "We couldn't load the campaign.");
      } finally {
        setIsLoading(false);
      }
    },
    [campaignId]
  );

  useEffect(() => {
    void loadCampaign();
  }, [loadCampaign]);

  const campaignHref = `${CAMPAIGNS}/${encodeURIComponent(campaignId)}`;
  const sessionHref = (id: string) => `${campaignHref}/sessions/${encodeURIComponent(id)}`;
  const loaded = campaign !== null;

  useEffect(() => {
    if (!campaign) return;
    const session = searchParams.get("session");
    if (session && campaign.assessmentSessions.some(({ id }) => id === session)) {
      router.replace(`${CAMPAIGNS}/${encodeURIComponent(campaignId)}/sessions/${encodeURIComponent(session)}`);
      return;
    }
    if (searchParams.get("create") === "1" && isLiveCampaign(campaign)) setIsCreateSessionOpen(true);
  }, [campaign, campaignId, router, searchParams]);

  const part = PARTS[searchParams.get("tab") ?? ""];
  useEffect(() => {
    if (loaded && part) document.getElementById(part)?.scrollIntoView();
  }, [loaded, part]);

  const canCreateSession = campaign ? isLiveCampaign(campaign) : false;
  const justCreated = searchParams.get("created");
  const editHref = `${campaignHref}/edit`;
  const candidates = useMemo(() => (campaign ? buildCandidateRows([campaign]) : []), [campaign]);

  const handleCreateSessionOpenChange = (open: boolean) => {
    setIsCreateSessionOpen(open);
    if (!open) {
      router.replace(campaignHref, { scroll: false });
      void loadCampaign(true);
    }
  };

  const goLive = async () => {
    setIsGoingLive(true);
    setError(null);
    try {
      await HiringManagerPortalClientService.goLive(campaignId);
      await loadCampaign(true);
    } catch (goLiveError) {
      setError(
        goLiveError instanceof Error
          ? goLiveError.message
          : "We couldn't put the campaign live."
      );
    } finally {
      setIsGoingLive(false);
    }
  };

  const deleteCampaign = async () => {
    if (!campaign) return;
    setIsDeleting(true);
    setError(null);
    try {
      await HiringManagerPortalClientService.deleteCampaign(campaignId);
      router.push("/hiring-manager-dashboard/campaigns/");
      router.refresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "We couldn't delete the campaign."
      );
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
    }
  };

  if (isLoading) {
    return (
      <>
        <BriefPanel title="Campaign" back={{ href: CAMPAIGNS, label: "Campaigns" }} />
        <BriefLoading label="Loading campaign…" rows={5} />
      </>
    );
  }

  if (!campaign) {
    return (
      <>
        <BriefPanel title="Campaign" back={{ href: CAMPAIGNS, label: "Campaigns" }} />
        <HmErrorBanner>{error || "We couldn't load the campaign."}</HmErrorBanner>
      </>
    );
  }

  const isDraft = campaign.status === "Draft";
  const isDeleted = isArchivedCampaign(campaign);
  const deletedCandidates = campaign.deletedCandidates ?? 0;
  const joined = campaign.joinedCandidates.length + deletedCandidates;
  const toDecide = candidates.filter(({ stage }) => stage === "decide").length;
  const notTold = candidates.filter(notToldYet);
  const needsAssessments = isDraft && campaign.assessmentStack.length === 0;
  const parts = buildCompositeStackEntries(campaign);
  const stages = STAGES.map(({ id, label }) => ({ id, label, count: candidates.filter(({ stage }) => stage === id).length }))
    .filter(({ id, count }) => id !== "interview" || count > 0);
  const listHref = (stage: string) => `${CANDIDATES}?campaign=${encodeURIComponent(campaign.id)}&stage=${stage}`;
  const startsOn = campaign.startsOn ? new Date(campaign.startsOn) : null;
  const starts = startsOn
    ? ` ${startsOn.getTime() > Date.now() ? "Starts" : "Started"} on ${day.format(startsOn)}.${campaign.endsOn ? ` Ends on ${day.format(new Date(campaign.endsOn))}.` : ""}`
    : campaign.startDate ? ` Starts ${campaign.startDate}.` : "";

  return (
    <>
      <BriefPanel
        title={campaign.name}
        back={{ href: CAMPAIGNS, label: "Campaigns" }}
        aside={<span className="font-semibold">{isDeleted ? "Deleted" : campaign.status}</span>}
        lead={
          <>
            {campaign.role}, {campaign.location}.{starts}
            {toDecide ? ` ${toDecide} ${toDecide === 1 ? "person is" : "people are"} waiting for your decision.` : ""}
            {campaign.access === "helper" ? " You're helping on this campaign." : ""}
          </>
        }
      >
        {isDeleted ? null : (
          <BriefPanelActions>
            {toDecide ? (
              <Link className={briefPanelMainClass} href={listHref("decide")}>
                Decide on {toDecide} {toDecide === 1 ? "candidate" : "candidates"}
              </Link>
            ) : null}
            {isDraft ? (
              <button type="button" className={briefPanelMainClass} onClick={() => void goLive()} disabled={isGoingLive || needsAssessments}>
                {isGoingLive ? "Going live…" : "Go live"}
              </button>
            ) : (
              <button type="button" className={toDecide ? briefPanelQuietClass : briefPanelMainClass} onClick={() => setIsCreateSessionOpen(true)}>
                Create session
              </button>
            )}
            <Link className={briefPanelQuietClass} href={editHref}>Edit campaign</Link>
          </BriefPanelActions>
        )}
      </BriefPanel>

      <div className="space-y-5">
        {isDraft && justCreated ? (
          <PortalAlert tone="info">
            <span role="status">
              {justCreated === "not-live"
                ? "Your campaign is saved as a draft, but it couldn't go live. Try Go live again."
                : "Saved as a draft. Go live when you're ready to add sessions and invite candidates."}
            </span>
          </PortalAlert>
        ) : null}
        {isDeleted ? (
          <PortalAlert tone="info">This campaign has been deleted. Its results are kept until their deletion date.</PortalAlert>
        ) : null}
        {error ? <HmErrorBanner>{error}</HmErrorBanner> : null}
        {needsAssessments ? (
          <BriefCallout
            title="Choose the assessments"
            action={<Button asChild className="min-h-12 px-6"><Link href={editHref}>Choose</Link></Button>}
          >
            A campaign needs at least one before it can go live.
          </BriefCallout>
        ) : null}

        <BriefCard id="candidates" aria-labelledby="campaign-everyone" className="scroll-mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <BriefCardTitle id="campaign-everyone">Where everyone is</BriefCardTitle>
            <p className="text-muted-foreground">
              <strong className="font-semibold text-foreground tabular-nums">{joined}</strong>{" "}
              <span>{`of ${campaign.expectedCandidates ?? campaign.candidateCount} expected${deletedCandidates > 0 ? `, ${deletedCandidates} since deleted` : ""}`}</span>
            </p>
          </div>
          {candidates.length ? (
            <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
              {stages.map(({ id, label, count }) => (
                <li key={id}>
                  <Link
                    href={listHref(id)}
                    className={cn(
                      "flex h-full min-h-24 flex-col justify-start rounded-[0.625rem] px-3.5 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      id === "decide" && count > 0 ? "bg-primary text-primary-foreground hover:bg-primary/90" : "bg-background hover:bg-muted",
                    )}
                  >
                    <span className="text-[2rem] font-semibold leading-tight tracking-[-0.02em] tabular-nums">{count}</span>
                    <span className="text-[0.9375rem] font-semibold">{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3">
              <p className="font-semibold">{deletedCandidates > 0 ? "No records left" : "No candidates joined yet"}</p>
              <p className="text-muted-foreground">
                {deletedCandidates > 0
                  ? "Everyone who joined has been deleted, because their records were old enough."
                  : isDraft ? "You can invite people once the campaign is live." : "Add a session, then invite candidates from it."}
              </p>
            </div>
          )}
          {deletedCandidates > 0 ? (
            <p className="mt-3 text-muted-foreground">{deletedCandidates} older record{deletedCandidates === 1 ? " has" : "s have"} been deleted.</p>
          ) : null}
          {notTold.length ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p>{notTold.length === 1 ? `${notTold[0]!.name} was rejected and hasn't been told.` : `${notTold.length} people were rejected and haven't been told.`}</p>
              <Button asChild variant="outline" className="min-h-12 px-6">
                <Link href={`${listHref("rejected")}&outcome=not_told`}>Choose who to email</Link>
              </Button>
            </div>
          ) : null}
        </BriefCard>

        <BriefCard id="sessions" aria-labelledby="campaign-sessions" className="scroll-mt-6">
          <BriefCardTitle id="campaign-sessions">Sessions</BriefCardTitle>
          {campaign.assessmentSessions.length === 0 ? (
            <p className="mt-2 text-muted-foreground">
              {canCreateSession
                ? "None yet. Candidates can't join until there's a session."
                : isDraft ? "You can add sessions once this campaign is live." : "This campaign had no sessions."}
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-border">
              {campaign.assessmentSessions.map((session) => {
                const name = getHmSessionDisplayName(session);
                const ended = session.status === "Closed" || session.status === "Cancelled";
                return (
                  <li key={session.id} className="grid items-center gap-x-8 gap-y-3 py-5 last:pb-0 md:grid-cols-[minmax(0,1fr)_11.25rem_auto]">
                    <div className="min-w-0">
                      <h3 className="flex flex-wrap items-center gap-3 break-words text-[1.125rem] font-semibold leading-snug">
                        {name}
                        <span className={cn("rounded-md px-2.5 py-1 text-[0.9375rem]", session.status === "Live" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{session.status}</span>
                      </h3>
                      <p className="break-words text-muted-foreground">{session.date}, {session.type === "Remote" ? "remote" : session.location}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground"><strong className="font-semibold text-foreground tabular-nums">{session.candidateCount} of {session.candidateLimit}</strong> places</p>
                      <BriefBar className="mt-2" value={session.candidateLimit ? (session.candidateCount / session.candidateLimit) * 100 : 0} />
                    </div>
                    <BriefRowLink href={sessionHref(session.id)} about={name}>Open session</BriefRowLink>
                    {ended ? null : <SessionAccessShare className="md:col-span-3" sessionId={session.id} accessValue={session.accessValue} />}
                  </li>
                );
              })}
            </ul>
          )}
        </BriefCard>

        {parts.length ? (
          <BriefCard id="score" aria-labelledby="campaign-score" className="scroll-mt-6">
            <BriefCardTitle id="campaign-score" className="mb-4">How the overall score is worked out</BriefCardTitle>
            <BriefParts
              label="How much each assessment counts"
              parts={parts.map(({ displayName, weight }) => {
                const version = getAssessmentVersion(displayName, campaign)?.label;
                return { id: displayName, name: version ? `${displayName}, ${version.toLowerCase()}` : displayName, size: Math.max(weight, 1), value: `${weight}%` };
              })}
            />
            <p className="mt-5 text-muted-foreground">
              {campaign.assessmentsLocked
                ? "Locked since the first candidate started, so everyone is scored the same way."
                : "You can change this until the first candidate starts."}
            </p>
          </BriefCard>
        ) : null}

        <HiringManagerCampaignTeamPanel campaignId={campaignId} readOnly={isDeleted} />

        {isDeleted || campaign.access === "helper" ? null : (
          <BriefCard aria-labelledby="campaign-delete" className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-[38rem]">
              <BriefCardTitle id="campaign-delete">Delete this campaign</BriefCardTitle>
              <p className="mt-1 text-muted-foreground">Its sessions close and nobody else can start. Results are kept until their deletion date.</p>
            </div>
            <Button type="button" variant="outline" className="min-h-12 px-6 text-destructive hover:text-destructive" onClick={() => setIsDeleteDialogOpen(true)}>
              Delete
            </Button>
          </BriefCard>
        )}
      </div>

      <HiringManagerSessionCreatePanel
        campaign={campaign}
        open={isCreateSessionOpen}
        onOpenChange={handleCreateSessionOpenChange}
      />

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {campaign.name}?</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              {deleteCampaignWarning(campaign.unfinishedCandidates ?? 0)} You can&apos;t undo
              this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Keep campaign</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void deleteCampaign()}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? "Deleting…" : "Delete campaign"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
