"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/dashboard/brief/page-header";
import { BriefBar, BriefCallout, BriefCard, BriefCardTitle, BriefEmpty, BriefLoading, BriefPill, statusTone } from "@/components/dashboard/brief/brief-ui";
import { CandidateEmailInvitesPanel } from "@/components/dashboard/candidate-email-invites-panel";
import { CandidateMessagesButton } from "@/components/dashboard/messages/candidate-messages-button";
import { SessionAccessShare } from "@/components/dashboard/session-access-share";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { OverallScore, scoreText } from "@/components/dashboard/brief/candidate-row-parts";
import { buildCandidateScores } from "@/lib/hiring-manager/candidate-rows";
import { buildCompositeStackEntries } from "@/lib/hiring-manager/campaign-stack-score";
import { computeDecisionReadyCompositeScore } from "@/lib/hiring-manager/composite-score";
import { getHmSessionDisplayName, getHmSessionStatus } from "@/lib/hiring-manager/session-display";
import { areAllSessionCandidatesComplete, getCandidateAssessmentProgress } from "@/lib/hiring-manager/session-completion";
import { cn } from "@/lib/utils";
import {
  HiringManagerPortalClientService,
  type HiringManagerSessionListItem,
} from "@/services/hiring-manager-portal-client.service";

type SessionCandidate = HiringManagerSessionListItem["candidates"][number];

const isLocked = ({ status }: SessionCandidate) => status === "locked" || status === "soft_locked";
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const longDay = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

function when(session: HiringManagerSessionListItem) {
  const at = session.startsAt ? new Date(session.startsAt) : null;
  if (!at || Number.isNaN(at.getTime())) return session.date;
  return `${longDay.format(at)}, ${clock.format(at)}`;
}

function findCampaignForSession(
  session: HiringManagerSessionListItem,
  campaignDetails: ReturnType<typeof useHiringManagerPortal>["campaignDetails"],
) {
  return (
    campaignDetails.find(
      (campaign) =>
        campaign.assessmentSessions.some((item) => item.id === session.id) ||
        campaign.name === session.campaign,
    ) ?? null
  );
}

export function HiringManagerSessionDetailView({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { sessions, campaignDetails, loading, error, lastRefreshAt, loadOverview } = useHiringManagerPortal();
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<SessionCandidate | null>(null);
  const [reason, setReason] = useState("");
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isCloseOpen, setIsCloseOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // The unlock button switches on by itself when the session starts.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const session = useMemo(() => sessions.find((item) => item.id === sessionId) ?? null, [sessionId, sessions]);
  const campaign = useMemo(
    () => (session ? findCampaignForSession(session, campaignDetails) : null),
    [campaignDetails, session],
  );
  const campaignHref = campaign
    ? `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaign.documentId ?? campaign.id)}`
    : "/hiring-manager-dashboard/campaigns";
  const refresh = () => void loadOverview(true);

  const run = async (id: string, action: () => Promise<unknown>, failed: string) => {
    setActionError(null);
    setBusy(id);
    try {
      await action();
      return true;
    } catch (problem) {
      setActionError(problem instanceof Error ? problem.message : failed);
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!session) {
    return (
      <>
        <PageHeader title="Session" back={{ href: "/hiring-manager-dashboard/campaigns", label: "Campaigns" }} />
        {loading ? <BriefLoading label="Loading session…" rows={5} /> : (
          <BriefEmpty title="We couldn't find this session" action={<Button className="h-10" onClick={() => void refresh()}>Try again</Button>}>
            {error || "It may have been deleted."}
          </BriefEmpty>
        )}
      </>
    );
  }

  const name = getHmSessionDisplayName(session);
  const stack = campaign?.assessmentStack ?? [];
  // A session can hold only an email address where the campaign has the name.
  const names = new Map(campaign?.joinedCandidates.map((candidate) => [candidate.id, candidate.name]));
  const candidates = session.candidates.map((candidate) => ({ ...candidate, name: names.get(candidate.id) || candidate.name }));
  const inPerson = session.type === "In-person";
  const ended = session.status === "Closed" || session.status === "Cancelled";
  const startsAt = session.startsAt ? new Date(session.startsAt).getTime() : 0;
  const canUnlock = !startsAt || Number.isNaN(startsAt) || now >= startsAt;
  // Online candidates let themselves in, but one moved from a room can still be locked.
  const waiting = ended ? [] : candidates.filter(isLocked);
  const finished = candidates.filter((candidate) => {
    const { completed, total } = getCandidateAssessmentProgress(candidate, stack.length);
    return completed >= total;
  }).length;
  const allFinished = areAllSessionCandidatesComplete(candidates, stack.length);
  const working = candidates.length - finished - waiting.length;
  const endedReason = ended ? "This session has ended, so you can't invite anyone." : undefined;

  const unlock = (candidate: SessionCandidate) =>
    run(candidate.id, async () => {
      await HiringManagerPortalClientService.unlockCandidate(candidate.id);
      await refresh();
    }, "We couldn't unlock the candidate.");

  const summary = [
    working ? `${working} working` : "",
    waiting.length ? `${waiting.length} waiting for you` : "",
    finished ? `${finished} finished` : "",
  ].filter(Boolean).join(", ");

  return (
    <>
      <PageHeader
        title={name}
        status={<BriefPill tone={statusTone(session.status)}>{getHmSessionStatus(session)}</BriefPill>}
        back={{ href: campaignHref, label: campaign?.name ?? "Campaigns" }}
        lead={
          <>
            {when(session)}{inPerson ? `, ${session.location}` : ", remote"}.{" "}
            {session.candidateCount} of {session.candidateLimit} places taken.
          </>
        }
      />

      <div className="ctrl-split"><div className="ctrl-split-grid">
      {ended ? null : (
        <BriefCard boxed className="ctrl-split-side ctrl-split-lead">
          <SessionAccessShare sessionId={session.id} accessValue={session.accessValue} layout="brief" />
        </BriefCard>
      )}
      <Tabs className={ended ? "col-span-full" : undefined} defaultValue={candidates.length || ended ? "room" : "invites"}>
        <TabsList className="mb-4 flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-none border-b border-border bg-transparent p-0">
          {[
            { id: "room", label: inPerson ? "In the room" : "Candidates" },
            { id: "invites", label: "Invites" },
            ...(inPerson ? [{ id: "slips", label: "Printed slips" }] : []),
          ].map(({ id, label }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="-mb-px min-h-11 rounded-none border-b-2 border-transparent px-3 text-[0.9375rem] font-semibold data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        {actionError ? <PortalAlert className="mb-5"><p>{actionError}</p></PortalAlert> : null}

        <TabsContent value="room" className="mt-0 space-y-4">
          {waiting.map((candidate) => (
            <BriefCallout
              key={candidate.id}
              title={`${candidate.name} is waiting to start`}
              action={
                <Button
                  className="h-10"
                  disabled={!canUnlock || busy !== null}
                  onClick={() => void unlock(candidate)}
                  aria-label={`Unlock assessments for ${candidate.name}`}
                >
                  {busy === candidate.id ? "Unlocking…" : "Unlock assessments"}
                </Button>
              }
            >
              {canUnlock
                ? inPerson ? "If they're in the room, unlock their assessments." : "Unlock their assessments so they can start."
                : "You can do this when the session starts."}
            </BriefCallout>
          ))}

          {candidates.length === 0 ? (
            <BriefEmpty title="Nobody has joined yet">
              {ended ? "Nobody joined this session." : "People appear here as they join."}
            </BriefEmpty>
          ) : (
            <BriefCard aria-labelledby="progress">
              <BriefCardTitle id="progress">{inPerson ? "How the room is getting on" : "How everyone is getting on"}</BriefCardTitle>
              <p className="mt-1 text-muted-foreground">
                {summary}.{finished < candidates.length && candidates.some(({ results }) => results.some(({ numericScore }) => numericScore !== null))
                  ? " Scores aren't final until someone finishes everything."
                  : ""}
              </p>
              <ul className="mt-3 border-t border-border">
                {candidates.map((candidate) => (
                  <Progress
                    key={candidate.id}
                    candidate={candidate}
                    weighted={campaign !== null}
                    campaign={campaign ?? { assessmentStack: candidate.results.map(({ assessment }) => assessment) }}
                    waiting={waiting.includes(candidate)}
                    reportHref={`/hiring-manager-dashboard/candidates/${candidate.id}/?sessionId=${session.id}&campaignId=${campaign?.id ?? ""}&from=session`}
                    busy={busy !== null}
                    onRemove={() => {
                      setReason("");
                      setRemoving(candidate);
                    }}
                  />
                ))}
              </ul>
            </BriefCard>
          )}

          {session.status === "Live" && candidates.length > 0 ? (
            <EndCard
              title="Close this session"
              action={
                <Button variant="outline" className="h-10" disabled={!allFinished || busy !== null} onClick={() => setIsCloseOpen(true)}>
                  Close session
                </Button>
              }
            >
              {allFinished
                ? "Everyone's finished. Close it so nobody else can join."
                : `You can close it when everyone's finished. ${candidates.length - finished} to go.`}
            </EndCard>
          ) : null}
          {session.candidateCount === 0 ? (
            <EndCard
              title="Delete this session"
              action={
                <Button variant="outline" className="h-10 text-destructive hover:text-destructive" disabled={busy !== null} onClick={() => setIsDeleteOpen(true)}>
                  Delete session
                </Button>
              }
            >
              Nobody has joined, so you can still delete it.
            </EndCard>
          ) : null}
        </TabsContent>

        {(["email", "slips"] as const).map((show) => (
          <TabsContent key={show} value={show === "email" ? "invites" : "slips"} className="mt-0">
            <CandidateEmailInvitesPanel
              show={show}
              sessionId={session.id}
              deliveryMode={session.type}
              candidateCount={session.candidateCount}
              candidateLimit={session.candidateLimit}
              pendingInvites={session.pendingInvites}
              disabled={ended}
              disabledReason={endedReason}
              onInvitesSent={refresh}
            />
          </TabsContent>
        ))}
      </Tabs>
      </div></div>

      <AlertDialog open={removing !== null} onOpenChange={(open) => { if (!open) setRemoving(null); }}>
        <AlertDialogContent>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!removing || !reason.trim()) return;
              const { id } = removing;
              setRemoving(null);
              void run(id, async () => {
                await HiringManagerPortalClientService.removeCandidateFromSession({ sessionId: session.id, candidateSessionId: id, reason: reason.trim() });
                await refresh();
              }, "We couldn't remove the candidate.");
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Remove {removing?.name ?? "them"} from this session?</AlertDialogTitle>
              <AlertDialogDescription className="sr-only">You can only do this before they start.</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="ctrl-field">
              <Label htmlFor="remove-reason" className="font-semibold">Why are you removing them?</Label>
              <Input id="remove-reason" placeholder=" " value={reason} onChange={(event) => setReason(event.target.value)} className="mt-2 h-10" />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel type="button">Keep them</AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={!reason.trim()}>Remove</Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
      <Confirm
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title={`Delete ${name}?`}
        keep="Keep session"
        confirm="Delete session"
        destructive
        onConfirm={async () => {
          const deleted = await run("session", () => HiringManagerPortalClientService.deleteSession(session.id), "We couldn't delete the session.");
          if (deleted) router.push(campaignHref);
        }}
      >
        You can&apos;t undo this. The access code will stop working.
      </Confirm>
      <Confirm
        open={isCloseOpen}
        onOpenChange={setIsCloseOpen}
        title={`Close ${name}?`}
        keep="Keep it open"
        confirm="Close session"
        onConfirm={() =>
          run("session", async () => {
            const closed = await HiringManagerPortalClientService.updateSessionStatus(session.id, "closed");
            if (!closed) throw new Error("We couldn't close the session. Try again.");
            await refresh();
          }, "We couldn't close the session.")
        }
      >
        Nobody else can join. We keep everyone&apos;s results.
      </Confirm>
    </>
  );
}

function EndCard({ title, children, action }: { title: string; children: React.ReactNode; action: React.ReactNode }) {
  const id = useId();
  return (
    <BriefCard aria-labelledby={id} className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 flex-1 basis-80">
        <BriefCardTitle id={id}>{title}</BriefCardTitle>
        <p className="mt-1 text-muted-foreground">{children}</p>
      </div>
      {action}
    </BriefCard>
  );
}

function Confirm({ open, onOpenChange, title, children, keep, confirm, destructive = false, onConfirm }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
  keep: string;
  confirm: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown>;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="leading-6">{children}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{keep}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => void onConfirm()}
            className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
          >
            {confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** One person, and each assessment's score as soon as it's marked. */
function Progress({ candidate, campaign, weighted, waiting, reportHref, busy, onRemove }: {
  candidate: SessionCandidate;
  campaign: Parameters<typeof buildCandidateScores>[0];
  /** Without the campaign's weights, an overall score could be wrong. */
  weighted: boolean;
  waiting: boolean;
  reportHref: string;
  busy: boolean;
  onRemove: () => void;
}) {
  const { completed, total } = getCandidateAssessmentProgress(candidate, campaign.assessmentStack.length);
  // Null until everything is marked.
  const overall = weighted ? computeDecisionReadyCompositeScore(buildCompositeStackEntries(campaign), candidate.results) : null;
  return (
    <li className="relative border-b border-border py-4 last:border-b-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            prefetch={false}
            href={reportHref}
            className="break-words font-semibold underline-offset-4 after:absolute after:inset-0 after:rounded-lg hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            {candidate.name}
          </Link>
          <p className="text-[0.9375rem] text-muted-foreground">
            {waiting ? "Waiting for you" : completed >= total ? "Finished" : completed ? `${completed} of ${total} done` : candidate.hasStartedAssessment ? "Started" : "Not started"}
          </p>
          <CandidateMessagesButton assignmentId={candidate.id} className="relative z-10 mt-2" />
        </div>
        {candidate.hasStartedAssessment
          ? (
            <span className="flex shrink-0 items-center gap-2">
              {overall === null ? null : <><span aria-hidden="true" className="text-[0.875rem] text-muted-foreground">Overall</span><OverallScore value={overall} /></>}
              <ChevronRight aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
            </span>
          )
          : <Button variant="outline" className="relative z-10 h-10 shrink-0" disabled={busy} onClick={onRemove}>Remove<span className="sr-only"> {candidate.name}</span></Button>}
      </div>
      {candidate.hasStartedAssessment ? (
        <ul className="mt-3 grid gap-x-3.5 gap-y-3 sm:grid-flow-col sm:auto-cols-fr">
          {buildCandidateScores(campaign, candidate.results).map((item) => {
            const { name, score, standard, status, metStandard, result } = item;
            return <li key={name} className="min-w-0">
              <BriefBar value={score ?? 0} below={metStandard === false} className="mb-1.5 h-1.5" />
              <span className="flex items-baseline justify-between gap-2 text-[0.875rem] leading-snug text-muted-foreground sm:block">
                <span className="block">{name}</span>
                {score === null ? (
                  <span className={cn("block", status === "abandoned" && "font-medium text-destructive")}>
                    {status === "pending" ? (result?.assessmentStatus === "in-progress" ? "Doing it now" : "Not started") : scoreText(item)}
                  </span>
                ) : (
                  <span className="block">
                    <span className="text-[1.125rem] font-semibold tabular-nums text-foreground">{Math.round(score)}</span>
                    {metStandard === false ? <span className="ml-1.5 font-medium text-destructive">{standard !== null && score < standard ? `Pass mark ${standard}` : "Didn't pass"}</span> : null}
                  </span>
                )}
              </span>
            </li>;
          })}
        </ul>
      ) : null}
    </li>
  );
}
