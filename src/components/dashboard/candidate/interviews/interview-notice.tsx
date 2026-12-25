"use client";

import Link from "next/link";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { useCandidateInterviews } from "@/context/candidate-interviews-provider";
import { isOver } from "@/lib/interviews/candidate";
import { interviewWhen } from "@/lib/interviews/progress";

/** On the first page, so they don't need the email to find their interview. */
export function InterviewNotice() {
  const { interviews } = useCandidateInterviews();
  const shown = (interviews ?? []).filter(
    (interview) => !isOver(interview) && !(interview.status === "to_book" && interview.changeRequested),
  );
  if (shown.length === 0) return null;
  return (
    <div className="mb-5 space-y-2">
      {shown.map(({ id, status, startsAt, role, organizationName }) => (
        <PortalAlert key={id} tone={status === "to_book" ? "warning" : "info"}>
          {status === "to_book"
            ? `${organizationName} would like to interview you for ${role}. `
            : `Your interview for ${role} is on ${interviewWhen(startsAt!)}. `}
          <Link href="/candidate-dashboard/interviews" className="underline underline-offset-4">
            {status === "to_book" ? "Choose a time" : "See your interview"}
          </Link>
        </PortalAlert>
      ))}
    </div>
  );
}
