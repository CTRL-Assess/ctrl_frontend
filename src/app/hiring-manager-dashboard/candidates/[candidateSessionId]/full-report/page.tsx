import { FullReportPage } from "@/components/dashboard/brief/full-report";

export default async function HiringManagerFullReportPage({ params }: { params: Promise<{ candidateSessionId: string }> }) {
  return <FullReportPage sessionId={(await params).candidateSessionId} />;
}
