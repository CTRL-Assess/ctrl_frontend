import { Suspense } from "react";
import {
  CandidateAssessmentsLoadingSkeleton,
  CandidateDashboardContent,
} from "@/components/dashboard/candidate-dashboard-content";
import { InterviewNotice } from "@/components/dashboard/candidate/interviews/interview-notice";

export const metadata = {
  title: "My assessments",
};

export default function CandidateDashboardOverviewPage() {
  return (
    <>
      <InterviewNotice />
      <Suspense fallback={<CandidateAssessmentsLoadingSkeleton />}>
        <CandidateDashboardContent />
      </Suspense>
    </>
  );
}
