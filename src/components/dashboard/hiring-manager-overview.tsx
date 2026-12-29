"use client";

import Link from "next/link";
import { useMemo } from "react";
import { PageHeader, PageHeaderActions, headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import {
  BriefCallout,
  BriefCard,
  BriefCardTitle,
  BriefEmpty,
  BriefLoading,
  BriefRowLink,
} from "@/components/dashboard/brief/brief-ui";
import { CampaignTable } from "@/components/dashboard/brief/campaign-table";
import { CandidateTable } from "@/components/dashboard/brief/candidate-table";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import { Button } from "@/components/ui/button";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { buildCandidateRows, candidateReportHref, notToldYet } from "@/lib/hiring-manager/candidate-rows";
import { getHmSessionDisplayName } from "@/lib/hiring-manager/session-display";
import type { HiringManagerSessionListItem } from "@/types/hiring-manager.types";

const CAMPAIGNS = "/hiring-manager-dashboard/campaigns";
const CANDIDATES = "/hiring-manager-dashboard/candidates";
const HOUR = 3_600_000;
/** More than this and the rest are a click away on Candidates. */
const SHOWN = 6;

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
  const { campaigns, campaignDetails, interviewsOn, rejectionEmailsOn, sessions, error, lastRefreshAt } = useHiringManagerPortal();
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
  const notTold = rejectionEmailsOn ? candidates.filter(notToldYet) : [];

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
  const open = campaigns.filter(({ status }) => status !== "Archived");
  const from = new Set(deciding.map(({ campaignName }) => campaignName));
  const nobodyYet = candidates.length === 0;
  const title = firstLoad || failed
    ? "Overview"
    : first
      ? `${people(deciding.length)} ${deciding.length === 1 ? "needs" : "need"} your decision`
      : campaigns.length === 0 ? "Create your first campaign" : "Nobody is waiting for your decision";
  const lead = firstLoad    ? undefined
    : failed
      ? "We couldn't load your campaigns."
    : first
      ? from.size === 1
        ? `${deciding.length === 1 ? "From" : "All from"} ${first.campaignName}.${deciding.length === 1 && first.finishedAt ? ` They finished on ${dayAndMonth.format(new Date(first.finishedAt))}.` : ""}`
        : `From ${from.size} campaigns.`
      : nobodyYet
        ? "Choose the role and the assessments, then invite people to a session."
        : "People appear here when they finish their assessments.";

  return (
    <>
      <PageHeader title={title} lead={lead}>
        <PageHeaderActions>
          {first ? <Link className={headerMainClass} href={candidateReportHref(first)}>Start with {first.name}</Link> : null}
          <Link className={first ? headerQuietClass : headerMainClass} href={`${CAMPAIGNS}/create`}>Create campaign</Link>
        </PageHeaderActions>
      </PageHeader>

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
                  action={<Button asChild className="h-10"><Link href={sessionHref(session)}>Open session</Link></Button>}
                >
                  {people(session.candidateCount, "person has", "people have")} joined{session.type === "In-person" ? ` in ${session.location}` : ""}.
                  {waiting.length === 1
                    ? ` ${waiting[0]!.name} is waiting for you to let them start.`
                    : waiting.length > 1 ? ` ${waiting.length} are waiting for you to let them start.` : ""}
                </BriefCallout>
              );
            })}

            <div className="ctrl-split">
              <div className="ctrl-split-grid">
                <div className="space-y-7">
                  {deciding.length ? (
                    <section aria-labelledby="needs-decision">
                      <ListTitle id="needs-decision" href={deciding.length > SHOWN ? `${CANDIDATES}?stage=decide` : undefined} more={`See all ${deciding.length}`}>Needs your decision</ListTitle>
                      <CandidateTable rows={deciding.slice(0, SHOWN)} interviewsOn={interviewsOn} showCampaign />
                    </section>
                  ) : null}
                  {campaigns.length ? (
                    <section aria-labelledby="overview-campaigns">
                      <ListTitle id="overview-campaigns" href={open.length > SHOWN ? CAMPAIGNS : undefined} more={`See all ${open.length}`}>Campaigns</ListTitle>
                      <CampaignTable campaigns={open.slice(0, SHOWN)} details={campaignDetails} />
                    </section>
                  ) : error ? null : (
                    <BriefEmpty title="No campaigns yet">Start with the role and the assessments you need.</BriefEmpty>
                  )}
                </div>

                {notTold.length || next.length ? (
                  <aside aria-label="Coming up" className="ctrl-split-side space-y-4">
                    {next.length ? (
                      <BriefCard boxed aria-labelledby="next-sessions">
                        <BriefCardTitle id="next-sessions">Next sessions</BriefCardTitle>
                        <ul className="mt-2 divide-y divide-border">
                          {next.slice(0, 3).map((session) => (
                            <li key={session.id} className="py-2.5 last:pb-0">
                              <Link href={sessionHref(session)} className="break-words font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{getHmSessionDisplayName(session)}</Link>
                              <p className="text-[0.875rem] text-muted-foreground">{shortDay.format(session.starts!)}, {clock.format(session.starts!)} · {session.type === "Remote" ? "Remote" : session.location}</p>
                              <p className="text-[0.875rem] text-muted-foreground">{session.candidateCount} of {session.candidateLimit} places taken</p>
                            </li>
                          ))}
                        </ul>
                      </BriefCard>
                    ) : null}
                    {notTold.length ? (
                      <BriefCard boxed>
                        <h2 className="font-semibold leading-snug">
                          {notTold.length === 1 ? `Tell ${notTold[0]!.name} they weren't successful` : `Tell ${notTold.length} candidates they weren't successful`}
                        </h2>
                        <p className="mt-1 text-[0.9375rem] text-muted-foreground">They haven&apos;t had an email yet.</p>
                        <Button asChild variant="outline" className="mt-3 h-10"><Link href={`${CANDIDATES}?outcome=not_told&stage=rejected`}>Choose who to email</Link></Button>
                      </BriefCard>
                    ) : null}
                  </aside>
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function ListTitle({ id, href, more, children }: { id: string; href?: string; more: string; children: React.ReactNode }) {
  return (
    <div className="mb-2 flex min-h-10 items-center justify-between gap-4">
      <h2 id={id} className="text-[1.0625rem] font-semibold">{children}</h2>
      {href ? <BriefRowLink href={href}>{more}</BriefRowLink> : null}
    </div>
  );
}
