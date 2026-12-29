"use client";

import Link from "next/link";
import { useMemo } from "react";
import { BriefPanel, BriefPanelActions, briefPanelMainClass, briefPanelQuietClass } from "@/components/dashboard/brief/brief-panel";
import {
  BriefCallout,
  BriefCard,
  BriefCardTitle,
  BriefEmpty,
  BriefLoading,
  BriefRowLink,
  briefTable,
} from "@/components/dashboard/brief/brief-ui";
import { BriefUpdated } from "@/components/dashboard/brief/brief-updated";
import { CandidateFlag, OverallScore } from "@/components/dashboard/brief/candidate-row-parts";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import { Button } from "@/components/ui/button";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { buildCandidateRows, candidateReportHref, describeScores, notToldYet } from "@/lib/hiring-manager/candidate-rows";
import { getHmSessionDisplayName } from "@/lib/hiring-manager/session-display";
import type { HiringManagerSessionListItem } from "@/types/hiring-manager.types";

const CAMPAIGNS = "/hiring-manager-dashboard/campaigns";
const CANDIDATES = "/hiring-manager-dashboard/candidates";
const HOUR = 3_600_000;
/** More than this and the rest are a click away on Candidates. */
const SHOWN = 6;

const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
const shortDay = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" });
const dayAndMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const people = (count: number, one = "candidate", many = "candidates") => `${count} ${count === 1 ? one : many}`;

type Session = HiringManagerSessionListItem & { campaignId: string | null; starts: number | null };
const sessionHref = ({ id, campaignId }: Session) =>
  campaignId ? `${CAMPAIGNS}/${campaignId}/sessions/${id}` : `${CAMPAIGNS}?tab=sessions&session=${id}`;

/** In the room, and can't begin until they're let in. */
const waitingToStart = (session: Session) =>
  session.type === "In-person"
    ? session.candidates.filter(({ status }) => status === "locked" || status === "soft_locked")
    : [];

export function HiringManagerOverview() {
  const { campaigns, campaignDetails, sessions, loading, error, lastRefreshAt, loadOverview } = useHiringManagerPortal();
  const firstLoad = lastRefreshAt === null && campaigns.length === 0 && !error;
  /** Nothing has loaded, so don't say what there is or isn't. */
  const failed = Boolean(error) && campaigns.length === 0;

  const candidates = useMemo(() => buildCandidateRows(campaignDetails), [campaignDetails]);
  const deciding = useMemo(
    () => candidates
      .filter(({ stage }) => stage === "decide")
      .sort((a, b) => (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~")),
    [candidates],
  );
  const notTold = candidates.filter(notToldYet);

  const { running, next } = useMemo(() => {
    const now = Date.now();
    const campaignOf = new Map(campaignDetails.flatMap(({ id, assessmentSessions }) => assessmentSessions.map((session) => [session.id, id] as const)));
    const all = sessions.map((session): Session => ({
      ...session,
      campaignId: campaignOf.get(session.id) ?? null,
      starts: session.startsAt ? new Date(session.startsAt).getTime() : null,
    }));
    return {
      running: all.filter((session) => session.status === "Live" && session.starts !== null && session.starts <= now && (now - session.starts < 12 * HOUR || waitingToStart(session).length > 0)),
      next: all
        .filter(({ status, starts }) => (status === "Upcoming" || status === "Live") && starts !== null && starts > now)
        .sort((a, b) => a.starts! - b.starts!),
    };
  }, [campaignDetails, sessions]);

  const first = deciding[0];
  const from = new Set(deciding.map(({ campaignName }) => campaignName));
  const nobodyYet = candidates.length === 0;
  const title = firstLoad || failed
    ? "Overview"
    : first
      ? `${people(deciding.length)} ${deciding.length === 1 ? "needs" : "need"} your decision`
      : campaigns.length === 0 ? "Create your first campaign" : "Nobody is waiting for your decision";
  const lead = firstLoad
    ? "Your campaigns, sessions and who needs a decision."
    : failed
      ? "We couldn't load your campaigns."
    : first
      ? from.size === 1
        ? `${deciding.length === 1 ? "From" : "All from"} ${first.campaignName}.${deciding.length === 1 && first.finishedAt ? ` They finished on ${dayAndMonth.format(new Date(first.finishedAt))}.` : ""}`
        : `From ${from.size} campaigns.`
      : nobodyYet
        ? "Choose the role and the assessments, then invite people to a session."
        : "Candidates show here when they finish their assessments.";

  const nextFor = (id: string, status: string, milestone: string) => {
    const toDecide = deciding.filter(({ campaignId }) => campaignId === id).length;
    if (toDecide) return <Link className="underline-offset-4 hover:underline" href={`${CANDIDATES}?campaign=${encodeURIComponent(id)}&stage=decide`}>Decide on {people(toDecide)}</Link>;
    if (status === "Draft") return "Finish it and go live";
    const session = next.find(({ campaignId }) => campaignId === id);
    return session ? `Next session ${shortDay.format(session.starts!)}` : milestone || "Nothing to do now";
  };

  return (
    <>
      <BriefPanel title={title} lead={lead}>
        <BriefPanelActions>
          {first ? <Link className={briefPanelMainClass} href={candidateReportHref(first)}>Start with {first.name}</Link> : null}
          <Link className={first ? briefPanelQuietClass : briefPanelMainClass} href={`${CAMPAIGNS}/create`}>Create campaign</Link>
        </BriefPanelActions>
      </BriefPanel>

      <div className="space-y-5">
        {error ? <HmErrorBanner>{error}</HmErrorBanner> : null}
        {firstLoad ? (
          <BriefLoading label="Loading your overview…" rows={5} />
        ) : (
          <>
            {running.map((session) => {
              const waiting = waitingToStart(session);
              return (
                <BriefCallout
                  key={session.id}
                  title={`${getHmSessionDisplayName(session)} is running now`}
                  action={<Button asChild className="min-h-12 px-6"><Link href={sessionHref(session)}>Open session</Link></Button>}
                >
                  {people(session.candidateCount, "person has", "people have")} joined{session.type === "In-person" ? ` in ${session.location}` : ""}.
                  {waiting.length === 1
                    ? ` ${waiting[0]!.name} is waiting for you to let them start.`
                    : waiting.length > 1 ? ` ${waiting.length} are waiting for you to let them start.` : ""}
                </BriefCallout>
              );
            })}

            {deciding.length ? (
              <BriefCard aria-labelledby="needs-decision">
                <BriefCardTitle id="needs-decision">Needs your decision</BriefCardTitle>
                <ul className="mt-1 divide-y divide-border">
                  {deciding.slice(0, SHOWN).map((candidate) => (
                    <li key={candidate.id} className="grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-x-5 gap-y-1 py-5 last:pb-0 sm:grid-cols-[3.75rem_minmax(0,1fr)_auto]">
                      <OverallScore value={candidate.overallScore} />
                      <div className="min-w-0">
                        <h3 className="break-words text-[1.125rem] font-semibold leading-snug">{candidate.name}</h3>
                        <p className="text-muted-foreground">
                          {describeScores(candidate.scores)}
                          {from.size > 1 ? ` ${candidate.campaignName}.` : ""}
                        </p>
                        <CandidateFlag scores={candidate.scores} />
                      </div>
                      <BriefRowLink className="col-start-2 sm:col-start-3" href={candidateReportHref(candidate)} about={candidate.name}>Read report</BriefRowLink>
                    </li>
                  ))}
                </ul>
                {deciding.length > SHOWN ? (
                  <div className="mt-5 border-t border-border pt-4">
                    <BriefRowLink href={`${CANDIDATES}?stage=decide`}>See all {deciding.length}</BriefRowLink>
                  </div>
                ) : null}
              </BriefCard>
            ) : null}

            {notTold.length || next.length ? (
              <div className="grid gap-5 sm:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
                {notTold.length ? (
                  <BriefCard>
                    <h2 className="text-[1.125rem] font-semibold leading-snug">
                      {notTold.length === 1 ? `Tell ${notTold[0]!.name} they weren't successful` : `Tell ${notTold.length} candidates they weren't successful`}
                    </h2>
                    <p className="mt-1 text-muted-foreground">Rejecting doesn&apos;t email anyone, so they don&apos;t know yet.</p>
                    <Button asChild variant="outline" className="mt-4 min-h-12 px-6"><Link href={`${CANDIDATES}?outcome=not_told&stage=rejected`}>Choose who to email</Link></Button>
                  </BriefCard>
                ) : null}
                {next[0] ? (
                  <BriefCard>
                    <h2 className="text-[1.125rem] font-semibold leading-snug">Next session, {day.format(next[0].starts!)}</h2>
                    <p className="mt-1 break-words text-muted-foreground">
                      {next[0].type === "Remote" ? "Remote" : next[0].location}, {clock.format(next[0].starts!)}. {next[0].candidateCount} of {next[0].candidateLimit} places taken.
                    </p>
                    <Button asChild variant="outline" className="mt-4 min-h-12 px-6"><Link href={sessionHref(next[0])}>Open session</Link></Button>
                  </BriefCard>
                ) : null}
              </div>
            ) : null}

            {campaigns.length ? (
              <BriefCard aria-labelledby="overview-campaigns">
                <BriefCardTitle id="overview-campaigns">Campaigns</BriefCardTitle>
                <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Campaigns table">
                  <table className={briefTable.table}>
                    <thead>
                      <tr>{["Campaign", "Role", "Status", "Candidates", "Next"].map((heading) => <th key={heading} scope="col" className={briefTable.head}>{heading}</th>)}</tr>
                    </thead>
                    <tbody className="[&>tr:last-child>*]:border-0">
                      {campaigns.filter(({ status }) => status !== "Archived").map((campaign) => {
                        const expected = campaignDetails.find(({ id }) => id === campaign.id)?.expectedCandidates;
                        return (
                          <tr key={campaign.id}>
                            <th scope="row" className={`${briefTable.cell} min-w-[11rem] font-semibold`}>
                              <Link className="underline-offset-4 hover:underline" href={`${CAMPAIGNS}/${campaign.id}`}>{campaign.name}</Link>
                            </th>
                            <td className={`${briefTable.cell} min-w-[9rem] text-muted-foreground`}>{campaign.role}</td>
                            <td className={briefTable.cell}>{campaign.status}</td>
                            <td className={`${briefTable.cell} whitespace-nowrap tabular-nums`}>{campaign.candidateCount}{expected ? ` of ${expected}` : ""}</td>
                            <td className={`${briefTable.cell} min-w-[11rem]`}>{nextFor(campaign.id, campaign.status, campaign.nextMilestone)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </BriefCard>
            ) : error ? null : (
              <BriefEmpty title="No campaigns yet">Create one when you know the role and the assessments you need.</BriefEmpty>
            )}
          </>
        )}
        <BriefUpdated at={lastRefreshAt} loading={loading} onRefresh={() => void loadOverview(true)} />
      </div>
    </>
  );
}
