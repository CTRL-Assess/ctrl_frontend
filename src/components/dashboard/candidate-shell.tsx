"use client";

import { PortalShell } from "@/components/dashboard/portal/portal-shell";
import { CandidateInterviewsProvider, useCandidateInterviews } from "@/context/candidate-interviews-provider";
import {
  candidateNavGroups,
  getActiveCandidateNavItem,
  getCandidateBreadcrumbs,
} from "@/lib/candidate-nav";

export function CandidateShell({ children }: { children: React.ReactNode }) {
  return (
    <CandidateInterviewsProvider>
      <Shell>{children}</Shell>
    </CandidateInterviewsProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { interviews } = useCandidateInterviews();
  return (
    <PortalShell
      brandSubtitle="Candidate portal"
      homeHref="/candidate-dashboard"
      navGroups={candidateNavGroups(Boolean(interviews?.length))}
      getBreadcrumbs={getCandidateBreadcrumbs}
      getActiveLabel={(pathname) => getActiveCandidateNavItem(pathname)?.label ?? "Candidate"}
      accessibilityDescription="Change how the candidate portal looks."
      maxWidthClass="max-w-[1600px]"
      compactNavigation
    >
      {children}
    </PortalShell>
  );
}
