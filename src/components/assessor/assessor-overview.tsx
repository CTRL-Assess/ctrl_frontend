"use client";

import Link from "next/link";
import { Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PortalPageHeader, PortalPanel } from "@/components/dashboard/portal/portal-ui";
import type { Stage2Interview } from "@/lib/assessor/stage2-fixtures";
import { assessorPaths } from "@/lib/assessor-nav";
import { CandidateAvatar, InterviewStatusBadge, PrototypeNotice } from "./assessor-ui";
import { formatInterviewDate, formatInterviewTime } from "./use-interview-record";

export function AssessorOverview({ interviews: unsorted }: { interviews: Stage2Interview[] }) {
  const interviews = [...unsorted].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  return (
    <div className="space-y-5">
      <PortalPageHeader
        eyebrow="Stage 2 interviews"
        title="Interviews"
        description="Candidates shortlisted from the Stage 1 virtual interview. Join each interview through Microsoft Teams."
        icon={Video}
      />
      <PrototypeNotice />
      <PortalPanel padding={false}>
        <ul className="divide-y divide-border">
          {interviews.map((interview) => (
            <li key={interview.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
              <div className="w-32 shrink-0 text-sm tabular-nums">
                <p className="font-display text-lg font-semibold">{formatInterviewTime(interview.scheduledAt)}</p>
                <p className="text-muted-foreground">{formatInterviewDate(interview.scheduledAt)}</p>
              </div>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <CandidateAvatar candidate={interview.candidate} />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {interview.candidate.name}
                    <InterviewStatusBadge status={interview.status} />
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{interview.role}</p>
                </div>
              </div>
              <Button asChild size="sm" variant={interview.status === "completed" ? "outline" : "default"} className="min-h-9 shrink-0">
                <Link href={assessorPaths.room(interview.id)}>
                  <Video className="h-4 w-4" aria-hidden="true" />
                  {interview.status === "completed" ? "View notes" : "Join interview"}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </PortalPanel>
    </div>
  );
}
