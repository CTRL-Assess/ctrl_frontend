import { notFound } from "next/navigation";
import { InterviewRoom } from "@/components/assessor/interview-room";
import { getInterview } from "@/lib/assessor/stage2-fixtures";

/** Full-screen interview room: the call on the left half, the shared form on the right. */
export default async function InterviewRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ interviewId: string }>;
  searchParams: Promise<{ as?: string | string[] }>;
}) {
  const interview = getInterview((await params).interviewId);
  if (!interview) notFound();
  // Prototype only: ?as= stands in for signing in as one of the assessors.
  const viewingAs = (await searchParams).as;
  const viewerId = interview.assessorIds.find((id) => id === viewingAs) ?? interview.assessorIds[0];
  return <InterviewRoom interview={interview} viewerId={viewerId} />;
}
