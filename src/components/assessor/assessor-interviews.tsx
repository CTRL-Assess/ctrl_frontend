"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CalendarPlus } from "lucide-react";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import {
  PortalAlert,
  PortalEmptyState,
  PortalPageHeader,
  PortalPanel,
  PortalSectionHeader,
} from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { assessorPaths } from "@/lib/assessor-nav";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import type { AssessorCampaign } from "@/types/assessor.types";
import type { AssessorInterview } from "@/types/interview.types";
import { AssessorInterviewRow } from "./assessor-interview-row";

type Loaded = { campaigns: AssessorCampaign[]; interviews: AssessorInterview[] };

const load = async (): Promise<Loaded> => {
  const [campaigns, interviews] = await Promise.all([
    interviewRequest<AssessorCampaign[]>("/assessor/campaigns"),
    interviewRequest<AssessorInterview[]>("/assessor/interviews"),
  ]);
  return { campaigns, interviews };
};

function runs({ startDate, endDate }: AssessorCampaign) {
  return endDate
    ? `${formatDate(startDate)} to ${formatDate(endDate)}`
    : `From ${formatDate(startDate)}`;
}

/** Sorts interviews by what the assessor has to do about them. */
function sorted(interviews: AssessorInterview[]) {
  const ahead = (one: AssessorInterview) =>
    one.status === "booked" && new Date(one.endsAt) > new Date();
  const mine = (one: AssessorInterview) => one.myStatus === "conducting";
  const late = (one: AssessorInterview) => one.myStatus === "absent";
  return {
    asked: interviews.filter((one) => ahead(one) && one.myStatus === "asked"),
    booked: interviews.filter((one) => ahead(one) && (mine(one) || late(one))),
    others: interviews.filter((one) => ahead(one) && !mine(one) && !late(one) && one.myStatus !== "asked"),
    // Newest first. Ones they were asked about but never answered are left out.
    finished: interviews.filter((one) => !ahead(one) && mine(one)).reverse(),
  };
}

function Section({
  title,
  description,
  interviews,
  onChange,
}: {
  title: string;
  description?: string;
  interviews: AssessorInterview[];
  onChange: () => Promise<void>;
}) {
  if (interviews.length === 0) return null;
  return (
    <section className="space-y-3">
      <PortalSectionHeader title={title} description={description} />
      <PortalPanel padding={false}>
        <ul className="divide-y divide-border" aria-label={title}>
          {interviews.map((interview) => (
            <AssessorInterviewRow key={interview.id} interview={interview} onChange={onChange} />
          ))}
        </ul>
      </PortalPanel>
    </section>
  );
}

/** The assessor's first page: what needs an answer, what's booked, and their campaigns. */
export function AssessorInterviews() {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setData(await load());
      setError(null);
    } catch (problem) {
      setError(messageFrom(problem));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const { asked, booked, others, finished } = sorted(data?.interviews ?? []);
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PortalPageHeader
        title="Interviews"
        description="Say when you're free, and which interviews you're conducting. All times are UK time."
        icon={CalendarClock}
      />
      {error ? (
        <PortalAlert tone="error">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>{error}</p>
            <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => void refresh()}>
              Try again
            </Button>
          </div>
        </PortalAlert>
      ) : null}
      {data === null ? (
        error ? null : (
          <p role="status" className="text-sm text-muted-foreground">
            Loading your interviews…
          </p>
        )
      ) : (
        <>
          <Section
            title="Are you conducting these?"
            description="You were free when the candidate booked. Each interview needs two of you. Once two say yes, everyone else gets the time back."
            interviews={asked}
            onChange={refresh}
          />
          <Section title="Your interviews" interviews={booked} onChange={refresh} />
          {data.campaigns.length > 0 && asked.length + booked.length === 0 ? (
            <PortalEmptyState
              icon={CalendarClock}
              title="No interviews booked"
              description="Candidates can only book times you've said you're free."
            />
          ) : null}
          <section className="space-y-3">
            {data.campaigns.length === 0 ? (
              <PortalEmptyState
                icon={CalendarClock}
                title="You're not on any campaigns"
                description="Campaigns show here when a hiring manager adds you, until they end."
              />
            ) : (
              <>
                <PortalSectionHeader title="Your campaigns" />
                <PortalPanel padding={false}>
                  <ul className="divide-y divide-border" aria-label="Your campaigns">
                    {data.campaigns.map((campaign) => (
                      <li
                        key={campaign.id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                      >
                        <div className="min-w-0 space-y-1">
                          <h3 className="break-words font-semibold text-foreground">{campaign.title}</h3>
                          <p className="break-words text-sm text-muted-foreground">
                            {[campaign.jobRole, campaign.location, runs(campaign)].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <Button asChild variant="outline" className="h-11 shrink-0 sm:h-10">
                          <Link
                            href={assessorPaths.campaign(campaign.id)}
                            aria-label={`Set when you're free for ${campaign.title}`}
                          >
                            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                            When you&apos;re free
                          </Link>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </PortalPanel>
              </>
            )}
          </section>
          <Section
            title="Others you could conduct"
            description="You said no, or enough people had already said yes."
            interviews={others}
            onChange={refresh}
          />
          <Section title="Finished" interviews={finished} onChange={refresh} />
        </>
      )}
    </div>
  );
}
