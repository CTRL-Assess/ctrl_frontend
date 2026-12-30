"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Check, MapPin } from "lucide-react";
import { BriefBar, BriefCallout, BriefCard, BriefCardTitle } from "@/components/dashboard/brief/brief-ui";
import { headerQuietClass, PageHeader, PageHeaderActions } from "@/components/dashboard/brief/page-header";
import { AssessmentBriefDialog } from "@/components/dashboard/candidate/assessment-brief-dialog";
import { LocationMapDialog } from "@/components/dashboard/location-map-dialog";
import { MyMessagePanel } from "@/components/dashboard/messages/my-messages";
import type { CandidateApplicationView } from "@/lib/candidate/portal";
import { cn } from "@/lib/utils";
import { assessmentItems, canStillTake, needsAudio, sessionGate, type AssessmentItem, type SessionGate } from "./items";
import { OpensIn, useMinute } from "./opens-in";
import { StartButton } from "./start-button";

const ADJUSTMENT = "/candidate-dashboard/support?action=reasonable-adjustment";
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const formatDay = (value?: string | null) => {
  const when = value ? new Date(value) : null;
  return when && !Number.isNaN(when.getTime()) ? date.format(when) : null;
};

function WhatToExpect({ item }: { item: AssessmentItem }) {
  return <AssessmentBriefDialog title={item.title} about={item.about} duration={item.duration} needsAudio={needsAudio(item.slug)} />;
}

/** What each state tells them, in a few words. Nothing hints at how they did. */
function StateWords({ item, gate, inRoom }: { item: AssessmentItem; gate: SessionGate; inRoom: boolean }) {
  switch (item.state) {
    case "ready":
      return <>{item.started ? "Started, not submitted" : item.next ? "Next" : "Ready"}{item.duration ? ` · about ${item.duration}` : null}</>;
    case "submitted":
      return <>Submitted{formatDay(item.completedAt) ? ` on ${formatDay(item.completedAt)}` : null}</>;
    case "retake":
      return <>Submitted. You can take it again if you want to.</>;
    case "interrupted":
      return <>This stopped before you finished. Your hiring team can let you start again.</>;
    case "waiting":
      if (gate.kind === "ended") return <>Not submitted</>;
      if (gate.kind === "closed") return <>You can&apos;t start this now.</>;
      return inRoom ? <>The assessor will unlock this in the room.</> : <>Your hiring team will unlock this.</>;
    case "not_open":
      return item.availableFrom ? <OpensIn at={item.availableFrom} /> : <>Opens soon</>;
    case "unavailable":
      return <>Don&apos;t start this yet. It isn&apos;t working at the moment, and we&apos;ve told your hiring team.</>;
  }
}

function Row({ item, place, gate, inRoom }: { item: AssessmentItem; place: number; gate: SessionGate; inRoom: boolean }) {
  const done = item.state === "submitted" || item.state === "retake";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-border py-4 last:border-b-0">
      {/* The same mark for every submitted one, whatever the result. */}
      <span aria-hidden="true" className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[0.875rem] font-semibold tabular-nums", item.next ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
        {done ? <Check className="h-4 w-4" /> : place}
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold">{item.title}</p>
        <p className="text-[0.9375rem] text-muted-foreground"><StateWords item={item} gate={gate} inRoom={inRoom} /></p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {item.state === "ready" && !item.next ? <StartButton item={item} quiet label={item.started ? "Carry on" : "Start"} /> : null}
        {item.state === "retake" ? <StartButton item={item} quiet label="Take again" /> : null}
        {/* The next one has it in its own box. */}
        {canStillTake(item) && !item.next && gate.kind !== "ended" ? <WhatToExpect item={item} /> : null}
      </div>
    </li>
  );
}

function Where({ application, onMessage }: { application: CandidateApplicationView; onMessage: () => void }) {
  const [open, setOpen] = useState(false);
  if (application.mode !== "in_person") return <>{application.modeLabel}</>;
  const address = application.raw.campaign?.location ?? "";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 rounded-sm font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <MapPin className="h-4 w-4" aria-hidden="true" />
        {address || "In person"}
      </button>
      <LocationMapDialog address={address} open={open} onOpenChange={setOpen} onMessage={onMessage} />
    </>
  );
}

/** Why they can't start: who unlocks it, or that the session is over. */
function GateCallout({ gate, inRoom, online }: { gate: SessionGate; inRoom: boolean; online: boolean }) {
  useMinute();
  if (gate.kind === "opens") {
    // Nobody unlocks an online session. It opens at its start time.
    const how = online ? "You can start your assessments then." : inRoom ? "The assessor will unlock your assessments in the room." : "Your hiring team will unlock your assessments.";
    return <BriefCallout title={<OpensIn at={gate.at} />}>{how} You don&apos;t need to do anything until then.</BriefCallout>;
  }
  if (gate.kind === "waiting") {
    if (!inRoom) return <BriefCallout title="Waiting for your hiring team">They&apos;ll unlock your assessments. If you expected to start by now, send them a message.</BriefCallout>;
    return <BriefCallout title="Waiting for the assessor">They&apos;ll unlock your assessments in the room. Tell them when you&apos;re ready.</BriefCallout>;
  }
  if (gate.kind === "closed") {
    return <BriefCallout title="You can't start these at the moment">Message your hiring team to find out when you can.</BriefCallout>;
  }
  if (gate.kind === "ended") {
    return <BriefCallout title={gate.cancelled ? "This session was cancelled" : "This session has closed"}>You can&apos;t start or carry on with assessments in it. If you didn&apos;t expect this, message your hiring team.</BriefCallout>;
  }
  return null;
}

function NextStep({ item }: { item: AssessmentItem }) {
  return (
    <BriefCard boxed aria-labelledby="next-step">
      <BriefCardTitle id="next-step">{item.started ? "Carry on" : "Next"}: {item.title}</BriefCardTitle>
      {item.duration ? <p className="mt-1 text-muted-foreground">About {item.duration}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <StartButton item={item} />
        <WhatToExpect item={item} />
      </div>
    </BriefCard>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <BriefCard aria-label={title}>
      <BriefCardTitle>{title}</BriefCardTitle>
      {children}
    </BriefCard>
  );
}

/** One session: what's next, how far they are, and every assessment in it. */
export function SessionView({ application }: { application: CandidateApplicationView }) {
  const [messaging, setMessaging] = useState(false);
  const gate = sessionGate(application);
  const inRoom = application.mode === "in_person";
  const items = assessmentItems(application, gate);
  const next = items.find((item) => item.next);
  const done = items.filter(({ state }) => state === "submitted" || state === "retake").length;
  const finished = items.length > 0 && done === items.length;
  const due = formatDay(application.dueAt);

  return (
    <div className="grid gap-7">
      <PageHeader
        title={application.role}
        lead={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{application.campaign}</span>
            <span aria-hidden="true">·</span>
            <Where application={application} onMessage={() => setMessaging(true)} />
            {due ? <><span aria-hidden="true">·</span><span>{due}</span></> : null}
          </span>
        }
      >
        <PageHeaderActions>
          <button id="message-team" type="button" className={headerQuietClass} onClick={() => setMessaging(true)}>Message the hiring team</button>
        </PageHeaderActions>
      </PageHeader>
      {messaging ? <MyMessagePanel assignmentId={application.key} campaign={application.campaign} returnTo="message-team" onClose={() => setMessaging(false)} /> : null}

      {finished ? (
        // Calm, not the amber of something that needs them.
        <BriefCard boxed aria-labelledby="finished">
          <BriefCardTitle id="finished">You&apos;ve finished</BriefCardTitle>
          <p className="mt-1 text-muted-foreground">The hiring team will contact you.</p>
        </BriefCard>
      ) : gate.kind !== "open" ? (
        <GateCallout gate={gate} inRoom={inRoom} online={application.mode === "remote"} />
      ) : next ? (
        <NextStep item={next} />
      ) : null}

      {items.length ? (
        <Section title="Your assessments">
          <div className="mt-2 flex items-center gap-3">
            <BriefBar value={(done / items.length) * 100} className="max-w-56 flex-1" />
            <span className="text-[0.9375rem] font-medium tabular-nums">{done} of {items.length} done</span>
          </div>
          <ol className="mt-2">
            {items.map((item, index) => <Row key={item.key} item={item} place={index + 1} gate={gate} inRoom={inRoom} />)}
          </ol>
        </Section>
      ) : (
        <Section title="No assessments yet">
          <p className="mt-1 text-muted-foreground">This session doesn&apos;t have any assessments yet. Message your hiring team if that looks wrong.</p>
        </Section>
      )}

      {finished || gate.kind === "ended" ? null : (
        <p className="text-[0.9375rem] text-muted-foreground">
          Need extra time or another adjustment?{" "}
          <Link href={ADJUSTMENT} className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Ask for an adjustment</Link>
        </p>
      )}
    </div>
  );
}
