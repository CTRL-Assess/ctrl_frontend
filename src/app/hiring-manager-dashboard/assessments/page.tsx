import { HiringManagerAssessmentLibrary } from "@/components/dashboard/hiring-manager-assessment-library";
import { HiringManagerPageHeader } from "@/components/dashboard/hiring-manager-page-header";
import { portalAlertErrorClass } from "@/components/dashboard/portal/portal-design-tokens";
import { cn } from "@/lib/utils";
import { getHiringManagerAssessments } from "@/services/hiring-manager-assessments.service";
import { BookOpenCheck } from "lucide-react";

// User-specific entitlement filtering uses cookies — keep route dynamic; data cache is Upstash-backed.
export const dynamic = "force-dynamic";

export default async function HiringManagerAssessmentsPage() {
  const { assessments, error } = await getHiringManagerAssessments({
    includeVersions: true,
  });

  return (
    <div className="max-w-7xl space-y-6">
      <HiringManagerPageHeader
        eyebrow="Assessment library"
        title="Assessments"
        description="See what each assessment covers and which versions you can use in a campaign."
        icon={<BookOpenCheck className="h-5 w-5" aria-hidden="true" />}
        notice={
          error ? (
            <p className={cn(portalAlertErrorClass, "max-w-3xl text-xs leading-5")}>
              {error}
            </p>
          ) : null
        }
      />

      <HiringManagerAssessmentLibrary assessments={assessments} />
    </div>
  );
}
