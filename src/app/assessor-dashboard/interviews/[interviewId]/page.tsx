import type { Metadata } from "next";
import { InterviewRoomScreen } from "@/components/assessor/interview-room";

export const metadata: Metadata = { title: "Interview" };

/** Fills the screen, so it's outside the rest of the portal's layout. */
export default async function InterviewPage({ params }: { params: Promise<{ interviewId: string }> }) {
  const { interviewId } = await params;
  return <InterviewRoomScreen key={interviewId} interviewId={interviewId} />;
}
