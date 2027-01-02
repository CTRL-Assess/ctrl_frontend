"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { AuthProvider } from "@/components/auth/auth-provider";
import { BriefFrame, type PortalParts } from "@/components/dashboard/brief/brief-shell";
import { AssessorPortalProvider, useAssessorPortal } from "@/context/assessor-portal-provider";
import { useOtherRole } from "@/hooks/use-other-role";
import { ASSESSOR_HOME, ASSESSOR_MAIN_NAV, ASSESSOR_MORE_NAV, isAssessorHome } from "@/lib/assessor-nav";
import { AssessorColumnSections } from "./assessor-column-sections";

/** Their interviews and campaigns: what the side bar shows, and the one refresh. */
function useAssessorSource() {
  const { loadedAt, load, sorted: { asked, toConfirm } } = useAssessorPortal();
  const manager = useOtherRole("hiring_manager");
  return {
    lastRefreshAt: loadedAt,
    load,
    roleShortcut: manager && { id: manager.id, label: "Back to hiring", icon: ArrowLeft },
    counts: { [ASSESSOR_HOME]: { value: asked.length + toConfirm.length, label: "to answer" } },
  };
}

const ASSESSOR: PortalParts = {
  portal: "assessor",
  home: ASSESSOR_HOME,
  under: "Assessor",
  mainNav: ASSESSOR_MAIN_NAV,
  moreNav: ASSESSOR_MORE_NAV,
  useSource: useAssessorSource,
  Sections: AssessorColumnSections,
  // On every page this got in the way of the work.
  mfaNudge: isAssessorHome,
  menuDescription: "Your interviews, when you're free, support and your account.",
};

export function AssessorShell({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <AssessorPortalProvider>
        <BriefFrame parts={ASSESSOR}>{children}</BriefFrame>
      </AssessorPortalProvider>
    </AuthProvider>
  );
}
