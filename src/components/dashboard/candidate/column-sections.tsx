"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { columnIconButton, columnRow, rise, Section } from "@/components/dashboard/brief/left-column";
import { AddSessionDialog } from "@/components/dashboard/candidate/add-session";
import { sessionGate } from "@/components/dashboard/candidate/assessments/items";
import { useCandidateInterviews } from "@/context/candidate-interviews-provider";
import { useCandidatePortal } from "@/context/candidate-portal-provider";
import { assessmentDay } from "@/lib/candidate/application-name";
import { isOpenToStart, sortApplications, type CandidateApplicationView } from "@/lib/candidate/portal";
import { cn } from "@/lib/utils";
import type { CandidateInterview } from "@/types/interview.types";

const HOME = "/candidate-dashboard";
const INTERVIEWS = "/candidate-dashboard/interviews";

const when = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

export const sessionHref = (key: string) => `${HOME}?session=${encodeURIComponent(key)}`;

/** "1 of 3 done", said the same way everywhere. */
export const doneOf = (application: CandidateApplicationView) => `${application.completedCount} of ${application.totalCount} done`;

/**
 * The one thing to do next: an interview time to choose, then the next
 * assessment they can start, then an interview that's booked. Opens the page
 * for it, never an assessment itself.
 */
export function nextForYou(applications: CandidateApplicationView[], interviews: CandidateInterview[] | null) {
  const toBook = interviews?.find(({ status }) => status === "to_book");
  if (toBook) return { href: INTERVIEWS, title: "Choose an interview time", detail: toBook.role };
  for (const application of sortApplications(applications, "attention")) {
    if (sessionGate(application).kind !== "open") continue;
    const assessment = application.assessments.find(isOpenToStart);
    if (assessment) return { href: sessionHref(application.key), title: assessment.name ?? "Your next assessment", detail: application.role };
  }
  const booked = interviews?.find(({ status, startsAt }) => status === "booked" && startsAt && Date.parse(startsAt) > Date.now());
  if (booked?.startsAt) return { href: INTERVIEWS, title: "Your interview", detail: `${when.format(new Date(booked.startsAt))}, UK time` };
  return null;
}

function Sections({ onGo }: { onGo?: () => void }) {
  const pathname = usePathname();
  const chosen = useSearchParams().get("session");
  const { applications } = useCandidatePortal();
  const { interviews } = useCandidateInterviews();
  const next = nextForYou(applications, interviews);
  const sessions = sortApplications(applications, "attention");
  const sessionsAt = next ? 2 : 0;
  const addSession = (
    <AddSessionDialog
      trigger={<button type="button" aria-label="Add a session" className={cn(columnIconButton, "h-8 w-8")}><Plus className="h-4 w-4" aria-hidden="true" /></button>}
    />
  );

  return (
    <>
      {next ? (
        <Section title="Next for you" place={0}>
          <div className="ctrl-column-row" style={rise(1)}>
            <Link href={next.href} onClick={onGo} className={cn(columnRow, "min-h-12 flex-col items-start justify-center gap-0 py-1.5")}>
              <span className="w-full truncate font-semibold text-foreground">{next.title}</span>
              <span className="w-full truncate text-[0.875rem]">{next.detail}</span>
            </Link>
          </div>
        </Section>
      ) : null}

      {/* With one session the page is the session, so a list would repeat it. */}
      {sessions.length > 1 ? (
        <Section title="Your sessions" place={sessionsAt} action={addSession}>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {sessions.map((application, index) => {
              const current = pathname === HOME && chosen === application.key;
              return (
                <li key={application.key} className="ctrl-column-row" style={rise(sessionsAt + index + 1)}>
                  <Link href={sessionHref(application.key)} onClick={onGo} aria-current={current ? "true" : undefined} className={cn(columnRow, "min-h-12 flex-col items-start justify-center gap-0 py-1.5", current && "bg-card font-semibold text-foreground hover:bg-card")}>
                    <span className="w-full truncate">{application.role}</span>
                    <span className="w-full truncate text-[0.875rem] font-normal">{[assessmentDay(application.startsAt), doneOf(application)].filter(Boolean).join(" · ")}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : sessions.length === 1 ? (
        <div className="ctrl-column-full mt-5">
          <AddSessionDialog trigger={<button type="button" className={cn(columnRow, "min-h-9")}><Plus className="h-4 w-4 shrink-0" aria-hidden="true" />Add a session</button>} />
        </div>
      ) : null}
    </>
  );
}

/** The candidate's part of the left column. */
export function CandidateColumnSections({ onGo }: { onGo?: () => void }) {
  return (
    <Suspense fallback={null}>
      <Sections onGo={onGo} />
    </Suspense>
  );
}
