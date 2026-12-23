"use client";

import Link from "next/link";
import { MapPin, Phone, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PortalPageHeader, PortalPanel } from "@/components/dashboard/portal/portal-ui";
import { assessorName, type InterviewMethod, type Stage2Interview } from "@/lib/assessor/stage2-fixtures";
import { assessorDemoPaths } from "@/lib/assessor-nav";
import { CandidateAvatar, InterviewStatusBadge, PrototypeNotice } from "./assessor-ui";
import { formatInterviewDate, formatInterviewTime, useInterviewRecord } from "./use-interview-record";

const METHOD = {
  teams: { label: "Microsoft Teams", icon: Video },
  face_to_face: { label: "Face to face", icon: MapPin },
  phone: { label: "Phone", icon: Phone },
} satisfies Record<InterviewMethod, unknown>;

function InterviewRow({ interview }: { interview: Stage2Interview }) {
  const { record } = useInterviewRecord(interview);
  const submitted = record.submission !== null;
  const { label, icon: MethodIcon } = METHOD[record.method];
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
      <div className="w-32 shrink-0 text-sm tabular-nums">
        <p className="font-display text-lg font-semibold">{formatInterviewTime(interview.scheduledAt)}</p>
        <p className="text-muted-foreground">{formatInterviewDate(interview.scheduledAt)}</p>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <CandidateAvatar candidate={interview.candidate} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {interview.candidate.name}
            <InterviewStatusBadge interview={interview} record={record} />
          </p>
          <p className="truncate text-sm text-muted-foreground">{interview.role}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            <MethodIcon className="h-3.5 w-3.5" aria-hidden="true" />{label} · Conducting: {interview.assessorIds.map(assessorName).join(", ")}
          </p>
        </div>
      </div>
      <Button asChild size="sm" variant={submitted ? "outline" : "default"} className="min-h-9 shrink-0">
        <Link href={assessorDemoPaths.room(interview.id)}>{submitted ? "View result" : "Open interview"}</Link>
      </Button>
    </li>
  );
}

export function AssessorOverview({ interviews: unsorted }: { interviews: Stage2Interview[] }) {
  const interviews = [...unsorted].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  return (
    <div className="space-y-5">
      <PortalPageHeader
        eyebrow="Stage 2 interviews"
        title="Interviews"
        description="Candidates sent to interview after finishing their assessments."
        icon={Video}
      />
      <PrototypeNotice />
      <PortalPanel padding={false}>
        <ul className="divide-y divide-border">
          {interviews.map((interview) => <InterviewRow key={interview.id} interview={interview} />)}
        </ul>
      </PortalPanel>
    </div>
  );
}
