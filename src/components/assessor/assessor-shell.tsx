"use client";

import { PortalShell } from "@/components/dashboard/portal/portal-shell";
import {
  ASSESSOR_DEMO_HOME,
  ASSESSOR_DEMO_NAV_GROUPS,
  ASSESSOR_HOME,
  ASSESSOR_NAV_GROUPS,
  getActiveAssessorNavItem,
  getAssessorBreadcrumbs,
} from "@/lib/assessor-nav";

export function AssessorShell({
  demo = false,
  children,
}: {
  /** The interview room preview, which nobody is signed in to. */
  demo?: boolean;
  children: React.ReactNode;
}) {
  return (
    <PortalShell
      brandSubtitle="Assessor"
      homeHref={demo ? ASSESSOR_DEMO_HOME : ASSESSOR_HOME}
      navGroups={demo ? ASSESSOR_DEMO_NAV_GROUPS : ASSESSOR_NAV_GROUPS}
      getBreadcrumbs={getAssessorBreadcrumbs}
      getActiveLabel={(pathname) => getActiveAssessorNavItem(pathname)?.label ?? "Interviews"}
      accessibilityDescription="Adjust the assessor portal display."
      maxWidthClass="max-w-[1600px]"
    >
      {children}
    </PortalShell>
  );
}
