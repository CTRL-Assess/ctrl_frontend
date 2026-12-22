"use client";

import { PortalShell } from "@/components/dashboard/portal/portal-shell";
import { ASSESSOR_BASE, ASSESSOR_NAV_GROUPS, getAssessorBreadcrumbs } from "@/lib/assessor-nav";

export function AssessorShell({ children }: { children: React.ReactNode }) {
  return (
    <PortalShell
      brandSubtitle="Assessor"
      homeHref={ASSESSOR_BASE}
      navGroups={ASSESSOR_NAV_GROUPS}
      getBreadcrumbs={getAssessorBreadcrumbs}
      getActiveLabel={() => "Interviews"}
      accessibilityDescription="Adjust the assessor portal display."
      maxWidthClass="max-w-[1600px]"
    >
      {children}
    </PortalShell>
  );
}
