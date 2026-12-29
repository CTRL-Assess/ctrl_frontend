"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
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
import { BriefPanel } from "@/components/dashboard/brief/brief-panel";
import { BriefCallout, BriefCard, BriefCardTitle, BriefEmpty, BriefLoading, BriefRowLink } from "@/components/dashboard/brief/brief-ui";
import { BriefUpdated } from "@/components/dashboard/brief/brief-updated";
import { CandidateEmailInvitesPanel } from "@/components/dashboard/candidate-email-invites-panel";
import { SessionAccessShare } from "@/components/dashboard/session-access-share";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { getHmAssessmentItemStatus } from "@/lib/assessment-result-status";
import { isSameAssessment } from "@/lib/hiring-manager/assessment-matching";
import { getHmSessionDisplayName } from "@/lib/hiring-manager/session-display";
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
  const [openId, setOpenId] = useState<string | null>(null);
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
  const refresh = () => loadOverview(true);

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
        <BriefPanel title="Session" back={{ href: "/hiring-manager-dashboard/campaigns", label: "Campaigns" }} />
        {loading ? <BriefLoading label="Loading session…" rows={5} /> : (
          <BriefEmpty title="We couldn't find this session" action={<Button className="min-h-12 px-6" onClick={() => void refresh()}>Try again</Button>}>
            {error || "It may have been deleted."}
          </BriefEmpty>
        )}
      </>
    );
  }

  const name = getHmSessionDisplayName(session);
  const stack = campaign?.assessmentStack ?? [];
  const { candidates } = session;
  const inPerson = session.type === "In-person";
  const ended = session.status === "Closed" || session.status === "Cancelled";
  const startsAt = session.startsAt ? new Date(session.startsAt).getTime() : 0;
  const canUnlock = !startsAt || Number.isNaN(startsAt) || now >= startsAt;
  const waiting = inPerson && !ended ? candidates.filter(isLocked) : [];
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
      <BriefPanel
        title={name}
        back={{ href: campaignHref, label: campaign?.name ?? "Campaigns" }}
        lead={
          <>
            {session.status === "Live"
              ? <><strong className="font-semibold text-foreground">Happening now</strong>{inPerson ? ` in ${session.location}` : ", remote"}{startsAt ? `, since ${clock.format(new Date(startsAt))}` : ""}.</>
              : <><strong className="font-semibold text-foreground">{session.status}.</strong> {when(session)}{inPerson ? `, ${session.location}` : ", remote"}.</>}{" "}
            {session.candidateCount} of {session.candidateLimit} places taken.
          </>
        }
      >
        {ended ? null : <SessionAccessShare sessionId={session.id} accessValue={session.accessValue} layout="brief" />}
      </BriefPanel>

      <Tabs defaultValue={candidates.length || ended ? "room" : "invites"}>
        <TabsList className="mb-5 flex h-auto w-full justify-start gap-7 overflow-x-auto rounded-none border-b border-border bg-transparent p-0">
          {[
            { id: "room", label: inPerson ? "In the room" : "Candidates" },
            { id: "invites", label: "Invites" },
            ...(inPerson ? [{ id: "slips", label: "Printed slips" }] : []),
          ].map(({ id, label }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="-mb-px min-h-12 rounded-none border-b-[3px] border-transparent px-0 text-[1.0625rem] font-semibold data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        {actionError ? <PortalAlert className="mb-5"><p>{actionError}</p></PortalAlert> : null}

        <TabsContent value="room" className="mt-0 space-y-5">
          {waiting.map((candidate) => (
            <BriefCallout
              key={candidate.id}
              title={`${candidate.name} is waiting to start`}
              action={
                <Button
                  className="min-h-12 px-6 text-[1.0625rem]"
                  disabled={!canUnlock || busy !== null}
                  onClick={() => void unlock(candidate)}
                  aria-label={`Unlock assessments for ${candidate.name}`}
                >
                  {busy === candidate.id ? "Unlocking…" : "Unlock assessments"}
                </Button>
              }
            >
              {canUnlock
                ? "Check they're in the room, then unlock their assessments."
                : "You can unlock their assessments when the session starts."}
            </BriefCallout>
          ))}

          {candidates.length === 0 ? (
            <BriefEmpty title="Nobody has joined yet">
              {ended ? "Nobody joined this session." : "People show here when they join with the access code or an invite."}
            </BriefEmpty>
          ) : (
            <BriefCard aria-labelledby="progress">
              <BriefCardTitle id="progress">{inPerson ? "How the room is getting on" : "How everyone is getting on"}</BriefCardTitle>
              <p className="mt-1 text-muted-foreground">{summary}.</p>
              <ul className="mt-4 border-t border-border">
                {candidates.map((candidate) => (
                  <Progress
                    key={candidate.id}
                    candidate={candidate}
                    stack={stack}
                    waiting={waiting.includes(candidate)}
                    open={openId === candidate.id}
                    onToggle={() => setOpenId((id) => (id === candidate.id ? null : candidate.id))}
                    reportHref={`/hiring-manager-dashboard/candidates/${candidate.id}/?sessionId=${session.id}&campaignId=${campaign?.id ?? ""}&from=session`}
                    removing={busy === candidate.id}
                    onRemove={(reason) =>
                      run(candidate.id, async () => {
                        await HiringManagerPortalClientService.removeCandidateFromSession({
                          sessionId: session.id,
                          candidateSessionId: candidate.id,
                          reason,
                        });
                        await refresh();
                      }, "We couldn't remove the candidate.")
                    }
                  />
                ))}
              </ul>
            </BriefCard>
          )}

          {session.status === "Live" && candidates.length > 0 ? (
            <EndCard
              title="Close this session"
              action={
                <Button variant="outline" className="min-h-12 px-6" disabled={!allFinished || busy !== null} onClick={() => setIsCloseOpen(true)}>
                  Close session
                </Button>
              }
            >
              {allFinished
                ? "Everyone has finished. Closing it stops anyone else joining."
                : `You can close it once everyone has finished. ${candidates.length - finished} still to go.`}
            </EndCard>
          ) : null}
          {session.candidateCount === 0 ? (
            <EndCard
              title="Delete this session"
              action={
                <Button variant="outline" className="min-h-12 px-6 text-destructive hover:text-destructive" disabled={busy !== null} onClick={() => setIsDeleteOpen(true)}>
                  Delete session
                </Button>
              }
            >
              You can only delete a session that nobody has joined.
            </EndCard>
          ) : null}
          <BriefUpdated at={lastRefreshAt} loading={loading} onRefresh={() => void refresh()} />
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
        Nobody else can join after this. Everyone&apos;s results are kept.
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

const PART_LABEL = { completed: "Done", submitted: "Being marked", abandoned: "Abandoned", now: "Now", pending: "" } as const;

/** One person and how far through each assessment they are. Scores stay in the report. */
function Progress({ candidate, stack, waiting, open, onToggle, reportHref, removing, onRemove }: {
  candidate: SessionCandidate;
  stack: readonly string[];
  waiting: boolean;
  open: boolean;
  onToggle: () => void;
  reportHref: string;
  removing: boolean;
  onRemove: (reason: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");
  const { completed, total } = getCandidateAssessmentProgress(candidate, stack.length);
  const names = stack.length ? stack : candidate.results.map(({ assessment }) => assessment);
  const parts = names.map((name) => {
    const result = candidate.results.find((item) => isSameAssessment(name, item.assessment));
    const status = getHmAssessmentItemStatus(result);
    return { name, state: status === "pending" && result?.assessmentStatus === "in-progress" ? ("now" as const) : status };
  });
  const id = `candidate-${candidate.id}`;
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="grid w-full grid-cols-[minmax(0,1fr)_1.5rem] items-center gap-x-6 gap-y-3 rounded-md py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_1.5rem]"
      >
        <span className="min-w-0">
          <span className="block break-words font-semibold">{candidate.name}</span>
          <span className="block text-[0.9375rem] text-muted-foreground">
            {waiting ? "Waiting for you" : completed >= total ? "Finished" : completed ? `${completed} of ${total} done` : candidate.hasStartedAssessment ? "Started" : "Not started"}
          </span>
        </span>
        <span className="col-span-2 row-start-2 grid gap-x-3.5 gap-y-3 sm:grid-flow-col sm:auto-cols-fr lg:col-span-1 lg:col-start-2 lg:row-start-1">
          {parts.map(({ name, state }) => (
            <span key={name} className="block min-w-0">
              <span
                aria-hidden="true"
                className={cn(
                  "mb-1.5 block h-2 rounded-full",
                  state === "completed" || state === "submitted"
                    ? "bg-[hsl(var(--brief-fill))]"
                    : state === "abandoned"
                      ? "bg-destructive"
                      : "bg-[hsl(var(--brief-track))]",
                )}
              />
              <span className="block text-[0.9375rem] leading-snug text-muted-foreground">
                {name}
                {PART_LABEL[state] ? <span className={cn("block font-medium text-foreground", state === "abandoned" && "text-destructive")}>{PART_LABEL[state]}</span> : <span className="sr-only">, not started</span>}
              </span>
            </span>
          ))}
        </span>
        <ChevronDown aria-hidden="true" className={cn("col-start-2 row-start-1 h-5 w-5 transition-transform motion-reduce:transition-none lg:col-start-3", open && "rotate-180")} />
      </button>
      {open ? (
        <div id={id} className="space-y-4 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="break-all text-muted-foreground">{candidate.email || "No email address"}</p>
            <BriefRowLink href={reportHref} about={candidate.name}>{completed >= total ? "Read report" : "See progress"}</BriefRowLink>
          </div>
          {candidate.hasStartedAssessment ? null : (
            <form
              className="rounded-[0.625rem] bg-muted p-5"
              onSubmit={(event) => {
                event.preventDefault();
                if (reason.trim()) void onRemove(reason.trim());
              }}
            >
              <Label htmlFor={`${id}-reason`} className="text-[1rem] font-semibold">Remove them from this session?</Label>
              <p className="mt-1 text-[0.9375rem] text-muted-foreground">Say why. You can only do this before they start.</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Input id={`${id}-reason`} value={reason} onChange={(event) => setReason(event.target.value)} className="h-12 min-w-0 flex-1 basis-64 bg-card" />
                <Button type="submit" variant="outline" className="min-h-12 px-6" disabled={!reason.trim() || removing}>
                  {removing ? "Removing…" : "Remove"}
                </Button>
              </div>
            </form>
          )}
        </div>
      ) : null}
    </li>
  );
}
