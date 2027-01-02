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
  PageHeader,
  PageHeaderActions,
  PageTabs,
  headerMainClass,
  headerQuietClass,
} from "@/components/dashboard/brief/page-header";
import {
  BriefBar,
  BriefCallout,
  BriefCard,
  BriefCardTitle,
  BriefEmpty,
  BriefLoading,
  BriefParts,
  BriefPill,
  BriefRowLink,
  statusTone,
} from "@/components/dashboard/brief/brief-ui";
import { CandidateTable, FIRST_FINISHED, sortCandidates } from "@/components/dashboard/brief/candidate-table";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import { HiringManagerCampaignTeamPanel } from "@/components/dashboard/hiring-manager-campaign-team";
import { HiringManagerSessionCreatePanel } from "@/components/dashboard/hiring-manager-session-create-panel";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { SetupSection, SetupSections } from "@/components/dashboard/brief/setup-menu";
import { InviteByEmail } from "@/components/dashboard/brief/invite-by-email";
import { SessionAccessShare } from "@/components/dashboard/session-access-share";
import { getAssessmentSettingsSummary } from "@/lib/hiring-manager/assessment-settings-display";
import { buildCandidateRows, candidateReportHref, notToldYet, type CandidateStage } from "@/lib/hiring-manager/candidate-rows";
import { buildCompositeStackEntries } from "@/lib/hiring-manager/campaign-stack-score";
import {
  deleteCampaignWarning,
  isArchivedCampaign,
  isLiveCampaign,
} from "@/lib/hiring-manager/campaign-status";
import { ctrlPassMark } from "@/lib/hiring-manager/pass-marks";
import { assessmentName, getAssessmentKey } from "@/lib/hiring-manager/assessment-matching";
import { getHmSessionDisplayName, getHmSessionStatus } from "@/lib/hiring-manager/session-display";
import { useFirstDraw } from "@/hooks/use-first-draw";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { usePortalReload } from "@/hooks/use-portal-refresh";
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
  { id: "doing", label: "In progress" },
  { id: "decide", label: "To decide" },
  { id: "interview", label: "Interviews" },
  { id: "passed", label: "Passed on" },
  { id: "rejected", label: "Rejected" },
];
type Tab = "sessions" | "candidates" | "setup";
/** What the address asks for. Links to the interview panels name the panel instead. */
function tabFromAddress(asked: string | null): Tab | null {
  if (typeof window !== "undefined" && window.location.hash.startsWith("#interview-")) return "setup";
  if (asked === "candidates" || asked === "sessions" || asked === "setup") return asked;
  return asked === "assessments" ? "setup" : null;
}

const hasEnded = ({ status }: { status: string }) => status === "Closed" || status === "Cancelled";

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
  const firstDraw = useFirstDraw();
  const [campaign, setCampaign] = useState<HiringManagerCampaignDetail | null>(() => (firstDraw ? null : HiringManagerPortalClientService.peekCampaignDetail(campaignId)));
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGoingLive, setIsGoingLive] = useState(false);
  const [isGoLiveDialogOpen, setIsGoLiveDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isCreateSessionOpen, setIsCreateSessionOpen] = useState(false);

  const loadCampaign = useCallback(
    async (force = false, quiet = false) => {
      if (!force) setIsLoading(true);
      if (!quiet) setError(null);
      try {
        setCampaign(await HiringManagerPortalClientService.getCampaignDetail(campaignId, { force }));
        return true;
      } catch (loadError) {
        if (!quiet) setError(loadError instanceof Error ? loadError.message : "We couldn't load the campaign.");
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [campaignId]
  );

  useEffect(() => {
    void loadCampaign();
  }, [loadCampaign]);
  usePortalReload((quiet) => loadCampaign(true, quiet));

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

  const askedTab = searchParams.get("tab");
  const [chosenTab, setChosenTab] = useState<Tab | null>(null);
  useEffect(() => {
    if (!loaded) return;
    const follow = () => setChosenTab(tabFromAddress(askedTab));
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [askedTab, loaded]);
  const [stage, setStage] = useState<CandidateStage | null>(null);
  const [sort, setSort] = useState(FIRST_FINISHED);
  const { interviewsOn, rejectionEmailsOn } = useHiringManagerPortal();
  const chooseTab = (tab: Tab) => {
    setChosenTab(tab);
    const address = new URL(window.location.href);
    address.search = `tab=${tab}`;
    address.hash = "";
    window.history.replaceState(null, "", address);
  };

  const canCreateSession = campaign ? isLiveCampaign(campaign) : false;
  const justCreated = searchParams.get("created");
  // Kept, because closing the session form tidies the address.
  const [copyProblem] = useState(() => searchParams.get("interviews"));
  const copyHref = `${CAMPAIGNS}/create?copy=${encodeURIComponent(campaignId)}`;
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

  if (isLoading && !campaign) {
    return (
      <>
        <PageHeader title="Campaign" back={{ href: CAMPAIGNS, label: "Campaigns" }} />
        <BriefLoading label="Loading campaign…" rows={5} />
      </>
    );
  }

  if (!campaign) {
    return (
      <>
        <PageHeader title="Campaign" back={{ href: CAMPAIGNS, label: "Campaigns" }} />
        <HmErrorBanner>{error || "We couldn't load the campaign."}</HmErrorBanner>
      </>
    );
  }

  const isDraft = campaign.status === "Draft";
  const isDeleted = isArchivedCampaign(campaign);
  const deletedCandidates = campaign.deletedCandidates ?? 0;
  const joined = campaign.joinedCandidates.length + deletedCandidates;
  const toDecide = candidates.filter(({ stage }) => stage === "decide").length;
  const notTold = rejectionEmailsOn ? candidates.filter(notToldYet) : [];
  const needsAssessments = isDraft && campaign.assessmentStack.length === 0;
  const parts = buildCompositeStackEntries(campaign);
  const stages = STAGES.map(({ id, label }) => ({ id, label, count: candidates.filter((candidate) => candidate.stage === id).length }))
    .filter(({ id, count }) => id !== "interview" || count > 0);
  const shown = sortCandidates(candidates.filter((candidate) => !stage || candidate.stage === stage), sort);
  const first = sortCandidates(candidates.filter((candidate) => candidate.stage === "decide"), FIRST_FINISHED)[0];
  const sessions = [...campaign.assessmentSessions].sort((a, b) => Number(hasEnded(a)) - Number(hasEnded(b)));
  const tab: Tab = chosenTab ?? "sessions";
  const listHref = (stage: string) => `${CANDIDATES}?campaign=${encodeURIComponent(campaign.id)}&stage=${stage}`;
  const startsOn = campaign.startsOn ? new Date(campaign.startsOn) : null;
  const starts = startsOn
    ? ` ${startsOn.getTime() > Date.now() ? "Starts" : "Started"} on ${day.format(startsOn)}.${campaign.endsOn ? ` Ends on ${day.format(new Date(campaign.endsOn))}.` : ""}`
    : campaign.startDate ? ` Starts ${campaign.startDate}.` : "";

  return (
    <>
      <PageHeader
        title={campaign.name}
        back={{ href: CAMPAIGNS, label: "Campaigns" }}
        status={<BriefPill tone={isDeleted ? "quiet" : statusTone(campaign.status)}>{isDeleted ? "Deleted" : campaign.status}</BriefPill>}
        lead={
          <>
            {campaign.role}, {campaign.location}.{starts}
            {campaign.access === "helper" ? " You're helping on this campaign." : ""}
          </>
        }
      >
        {isDeleted ? <PageHeaderActions><Link className={headerQuietClass} href={copyHref}>Copy<span className="sr-only"> campaign</span></Link></PageHeaderActions> : (
          <PageHeaderActions>
            {first ? (
              <Link className={headerMainClass} href={candidateReportHref(first!)}>
                Decide on {toDecide} {toDecide === 1 ? "candidate" : "candidates"}
              </Link>
            ) : null}
            {isDraft ? (
              <button type="button" className={headerMainClass} onClick={() => setIsGoLiveDialogOpen(true)} disabled={isGoingLive || needsAssessments}>
                {isGoingLive ? "Going live…" : "Go live"}
              </button>
            ) : (
              <button type="button" className={toDecide ? headerQuietClass : headerMainClass} onClick={() => setIsCreateSessionOpen(true)}>
                Create session
              </button>
            )}
            <Link className={headerQuietClass} href={editHref}>Edit<span className="sr-only"> campaign</span></Link>
            <Link className={headerQuietClass} href={copyHref}>Copy<span className="sr-only"> campaign</span></Link>
          </PageHeaderActions>
        )}
      </PageHeader>

      <div className="space-y-5">
        {isDraft && justCreated ? (
          <PortalAlert tone="info">
            <span role="status">
              {justCreated === "not-live"
                ? "Your draft is saved, but it couldn't go live. Try again."
                : "This is a draft. Go live to add sessions and invite people."}
            </span>
          </PortalAlert>
        ) : null}
        {copyProblem ? (
          <PortalAlert tone="warning">
            {copyProblem === "not-copied"
              ? "We couldn't copy the interview setup. You can add it in Setup."
              : `${copyProblem} interview ${copyProblem === "1" ? "question wasn't" : "questions weren't"} copied, because CTRL has changed or removed ${copyProblem === "1" ? "it" : "them"} since. Check the questions in Setup.`}
          </PortalAlert>
        ) : null}
        {isDeleted ? (
          <PortalAlert tone="info">This campaign has been deleted. We keep its results until their deletion date.</PortalAlert>
        ) : null}
        {error ? <HmErrorBanner>{error}</HmErrorBanner> : null}
        {needsAssessments ? (
          <BriefCallout
            title="Choose the assessments"
            action={<Button asChild className="h-10"><Link href={editHref}>Choose</Link></Button>}
          >
            You need at least one before you go live.
          </BriefCallout>
        ) : null}

        <PageTabs
          label="Show"
          value={tab}
          onChange={chooseTab}
          choices={[
            { id: "sessions", label: "Sessions", count: sessions.length },
            { id: "candidates", label: "Candidates", count: candidates.length },
            { id: "setup", label: "Setup" },
          ]}
        />

        {tab === "candidates" ? (
          <>
            {candidates.length ? (
              <>
                <div role="group" aria-label="Show one stage" className="-mx-1 flex flex-wrap gap-2 px-1">
                  {stages.map(({ id, label, count }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={stage === id}
                      disabled={!count}
                      onClick={() => setStage((current) => (current === id ? null : id))}
                      className={cn(
                        "inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-[0.9375rem] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground",
                        stage === id ? "border-primary bg-primary/10" : "border-border enabled:hover:bg-muted",
                      )}
                    >
                      {label}
                      <span className={cn("font-semibold tabular-nums", count > 0 && id === "decide" && "text-primary")}>{count}</span>
                    </button>
                  ))}
                </div>
                {notTold.length ? (
                  <BriefCallout
                    title={notTold.length === 1 ? `${notTold[0]!.name} was rejected and hasn't been told` : `${notTold.length} people were rejected and haven't been told`}
                    action={<Button asChild variant="outline" className="h-10"><Link href={`${listHref("rejected")}&outcome=not_told`}>Choose who to email</Link></Button>}
                  />
                ) : null}
                <CandidateTable rows={shown} interviewsOn={interviewsOn} rejectionEmailsOn={rejectionEmailsOn} showCampaign={false} sort={sort} onSort={setSort} from="campaign"
                  onRetry={rejectionEmailsOn ? async ({ id }) => {
                    await HiringManagerPortalClientService.retryRejectionEmail(id);
                    await loadCampaign(true);
                  } : undefined}
                />
              </>
            ) : (
              <BriefEmpty title={deletedCandidates > 0 ? "No records left" : "No candidates joined yet"}>
                {deletedCandidates > 0
                  ? "Their records reached their deletion date, so they've been deleted."
                  : isDraft ? "Go live first, then you can invite people." : "Add a session to start inviting people."}
              </BriefEmpty>
            )}
            <p className="text-[0.9375rem] text-muted-foreground">
              <strong className="font-semibold tabular-nums text-foreground">{joined}</strong>{" "}
              <span>{`of ${campaign.expectedCandidates ?? campaign.candidateCount} expected${deletedCandidates > 0 ? `, ${deletedCandidates} since deleted` : ""}`}</span>
              {deletedCandidates > 0 ? <span>. {deletedCandidates} older record{deletedCandidates === 1 ? " has" : "s have"} been deleted.</span> : null}
            </p>
          </>
        ) : null}

        {tab === "sessions" ? (
          sessions.length === 0 ? (
            <BriefEmpty title="No sessions yet">
              {canCreateSession
                ? "Add one so candidates can join."
                : isDraft ? "Go live first, then you can add one." : "This campaign had no sessions."}
            </BriefEmpty>
          ) : (
            <BriefCard aria-label="Sessions">
              <ul className="divide-y divide-border">
                {sessions.map((session) => {
                  const name = getHmSessionDisplayName(session);
                  return (
                    <li key={session.id} className="grid items-center gap-x-6 gap-y-2.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_8.5rem_auto]">
                      <div className="min-w-0">
                        <h3 className="flex flex-wrap items-center gap-2.5 break-words font-semibold leading-snug">
                          {name}
                          <BriefPill tone={statusTone(session.status)}>{getHmSessionStatus(session)}</BriefPill>
                        </h3>
                        <p className="break-words text-[0.9375rem] text-muted-foreground">{session.date}, {session.type === "Remote" ? "remote" : session.location}</p>
                      </div>
                      <div className="text-[0.9375rem]">
                        <p className="text-muted-foreground"><strong className="font-semibold tabular-nums text-foreground">{session.candidateCount} of {session.candidateLimit}</strong> places</p>
                        <BriefBar className="mt-1.5" value={session.candidateLimit ? (session.candidateCount / session.candidateLimit) * 100 : 0} />
                      </div>
                      <BriefRowLink href={sessionHref(session.id)} about={name}>Open session</BriefRowLink>
                      {hasEnded(session) ? null : <SessionAccessShare className="sm:col-span-3" sessionId={session.id} accessValue={session.accessValue} invite={<InviteByEmail session={session} onSent={() => loadCampaign(true, true)} />} />}
                    </li>
                  );
                })}
              </ul>
            </BriefCard>
          )
        ) : null}

        {tab === "setup" ? (
          <SetupSections>
        {parts.length ? (
          <SetupSection id="score"><BriefCard aria-labelledby="campaign-score">
            <BriefCardTitle id="campaign-score" className="mb-4">How candidates are scored</BriefCardTitle>
            <BriefParts
              label="How much each assessment counts, and its pass mark"
              parts={parts.map(({ displayName, slug = getAssessmentKey(displayName), weight }) => {
                const version = getAssessmentVersion(displayName, campaign)?.label.match(/v[\d.]+$/)?.[0];
                const name = assessmentName(displayName);
                return { id: displayName, name: version ? `${name}, ${version}` : name, size: Math.max(weight, 1), value: `${weight}%`, note: `Pass mark ${campaign.assessmentPassMarks?.[slug] ?? ctrlPassMark(slug)}` };
              })}
            />
            <p className="mt-5 text-muted-foreground">
              {campaign.assessmentsLocked
                ? "Locked, because someone has started. Everyone is scored the same way."
                : "You can change these until someone starts."}
            </p>
          </BriefCard></SetupSection>
        ) : null}

        <div className="ctrl-plain"><HiringManagerCampaignTeamPanel campaignId={campaignId} readOnly={isDeleted} /></div>

        {isDeleted || campaign.access === "helper" ? null : (
          <SetupSection id="delete"><BriefCard aria-labelledby="campaign-delete" className="border-t border-border pt-7 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-[38rem]">
              <BriefCardTitle id="campaign-delete">Delete this campaign</BriefCardTitle>
              <p className="mt-1 text-muted-foreground">Its sessions will close and nobody else can start. We keep the results until their deletion date.</p>
            </div>
            <Button type="button" variant="outline" className="h-10 text-destructive hover:text-destructive" onClick={() => setIsDeleteDialogOpen(true)}>
              Delete
            </Button>
          </BriefCard></SetupSection>
        )}
          </SetupSections>
        ) : null}
      </div>

      <HiringManagerSessionCreatePanel
        campaign={campaign}
        open={isCreateSessionOpen}
        onOpenChange={handleCreateSessionOpenChange}
      />

      {/* Going live can't be undone, and it fixes how the campaign is run. */}
      <AlertDialog open={isGoLiveDialogOpen} onOpenChange={setIsGoLiveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Go live with {campaign.name}?</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              You can then add sessions and invite people. You can&apos;t turn it back into a draft, or change
              how it&apos;s delivered.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not yet</AlertDialogCancel>
            <AlertDialogAction onClick={() => void goLive()}>Go live</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
