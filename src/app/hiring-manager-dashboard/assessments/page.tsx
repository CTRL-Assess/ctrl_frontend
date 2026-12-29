import { HiringManagerAssessmentLibrary } from "@/components/dashboard/hiring-manager-assessment-library";
import { getHiringManagerAssessments } from "@/services/hiring-manager-assessments.service";

// User-specific entitlement filtering uses cookies — keep route dynamic; data cache is Upstash-backed.
export const dynamic = "force-dynamic";

export default async function HiringManagerAssessmentsPage() {
  const { assessments, error } = await getHiringManagerAssessments({
    includeVersions: true,
  });

  return <HiringManagerAssessmentLibrary assessments={assessments} notice={error} />;
}
