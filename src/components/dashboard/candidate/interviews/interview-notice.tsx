"use client";

import Link from "next/link";
import { BriefCallout } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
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
    <div className="mb-6 grid gap-2">
      {shown.map(({ id, status, startsAt, role, organizationName }) => (
        <BriefCallout
          key={id}
          title={status === "to_book" ? `${organizationName} would like to interview you for ${role}.` : `Your interview for ${role} is on ${interviewWhen(startsAt!)}.`}
          action={
            <Link href="/candidate-dashboard/interviews" className={status === "to_book" ? headerMainClass : headerQuietClass}>
              {status === "to_book" ? "Choose a time" : "See your interview"}
            </Link>
          }
        />
      ))}
    </div>
  );
}
