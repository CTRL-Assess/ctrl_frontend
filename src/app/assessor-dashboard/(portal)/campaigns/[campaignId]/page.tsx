import { AssessorAvailabilityPage } from "@/components/assessor/assessor-availability";

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  return <AssessorAvailabilityPage campaignId={(await params).campaignId} />;
}
