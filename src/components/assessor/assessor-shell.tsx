"use client";

import { PortalShell } from "@/components/dashboard/portal/portal-shell";
import {
  ASSESSOR_HOME,
  ASSESSOR_NAV_GROUPS,
  getActiveAssessorNavItem,
  getAssessorBreadcrumbs,
} from "@/lib/assessor-nav";

export function AssessorShell({ children }: { children: React.ReactNode }) {
  return (
    <PortalShell
      brandSubtitle="Assessor"
      homeHref={ASSESSOR_HOME}
      navGroups={ASSESSOR_NAV_GROUPS}
      getBreadcrumbs={getAssessorBreadcrumbs}
      getActiveLabel={(pathname) => getActiveAssessorNavItem(pathname)?.label ?? "Interviews"}
      accessibilityDescription="Change how the assessor portal looks."
      maxWidthClass="max-w-[1600px]"
    >
      {children}
    </PortalShell>
  );
}
