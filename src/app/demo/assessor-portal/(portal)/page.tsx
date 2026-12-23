import { AssessorOverview } from "@/components/assessor/assessor-overview";
import { listInterviews } from "@/lib/assessor/stage2-fixtures";

export default function AssessorOverviewPage() {
  return <AssessorOverview interviews={listInterviews()} />;
}
