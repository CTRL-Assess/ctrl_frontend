import { notFound } from "next/navigation";
import { InterviewRoom } from "@/components/assessor/interview-room";
import { getInterview } from "@/lib/assessor/stage2-fixtures";

/** Full-screen interview room: Teams on the left half, questions and scoring on the right. */
export default async function InterviewRoomPage({ params }: { params: Promise<{ interviewId: string }> }) {
  const interview = getInterview((await params).interviewId);
  if (!interview) notFound();
  return <InterviewRoom interview={interview} />;
}
