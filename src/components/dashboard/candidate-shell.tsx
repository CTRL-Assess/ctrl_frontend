"use client";

import { useCallback, useMemo } from "react";
import { CANDIDATE_THEMES } from "@/components/accessibility/accessibility-dropdown";
import { BriefShell, type PortalParts } from "@/components/dashboard/brief/brief-shell";
import { sessionGate } from "@/components/dashboard/candidate/assessments/items";
import { CandidateColumnSections } from "@/components/dashboard/candidate/column-sections";
import { CandidateInterviewsProvider, useCandidateInterviews } from "@/context/candidate-interviews-provider";
import { CandidatePortalProvider, useCandidatePortal } from "@/context/candidate-portal-provider";
import { isCandidateAssessmentSubmitted } from "@/lib/candidate/assessment-progress";
import {
  CANDIDATE_MAIN_NAV,
  CANDIDATE_MAIN_NAV_WITH_INTERVIEWS,
  CANDIDATE_PHONE_NAV,
  CANDIDATE_PHONE_NAV_WITH_INTERVIEWS,
  MY_ASSESSMENTS,
} from "@/lib/candidate-nav";

/** Their sessions and interviews: what the side bar shows, and the one refresh. */
function useCandidateSource() {
  const { applications, lastRefreshAt, refresh } = useCandidatePortal();
  const { reload } = useCandidateInterviews();
  const load = useCallback(async (force: boolean) => {
    const [loaded] = await Promise.all([refresh({ force, preserveOnError: true }), reload()]);
    return loaded;
  }, [refresh, reload]);
  const left = useMemo(
    // Nothing in a closed or cancelled session is left to do.
    () => applications
      .filter((application) => sessionGate(application).kind !== "ended")
      .reduce((sum, { assessments }) => sum + assessments.filter(({ status }) => !isCandidateAssessmentSubmitted(status)).length, 0),
    [applications],
  );
  return { lastRefreshAt, load, counts: { [MY_ASSESSMENTS.href]: { value: left, label: "left to do" } } };
}

const CANDIDATE: PortalParts = {
  portal: "candidate",
  home: "/candidate-dashboard",
  label: "Candidate portal",
  mainNav: CANDIDATE_MAIN_NAV,
  moreNav: [],
  phoneNav: CANDIDATE_PHONE_NAV,
  menuInWords: true,
  useSource: useCandidateSource,
  Sections: CandidateColumnSections,
  // It decides for itself, and waits for anyone taking assessments in person.
  mfaNudge: () => true,
  menuDescription: "Your assessments, support, accessibility settings and account.",
  themes: CANDIDATE_THEMES,
  defaultTheme: "daylight",
  // They're new to it, so the menu shows everything.
  startFull: true,
};
const WITH_INTERVIEWS: PortalParts = { ...CANDIDATE, mainNav: CANDIDATE_MAIN_NAV_WITH_INTERVIEWS, phoneNav: CANDIDATE_PHONE_NAV_WITH_INTERVIEWS };

function Frame({ children }: { children: React.ReactNode }) {
  const { interviews } = useCandidateInterviews();
  return <BriefShell parts={interviews?.length ? WITH_INTERVIEWS : CANDIDATE}>{children}</BriefShell>;
}

/** Loaded once here, because the side bar shows sessions on every page. */
export function CandidateShell({ children }: { children: React.ReactNode }) {
  return (
    <CandidateInterviewsProvider>
      <CandidatePortalProvider>
        <Frame>{children}</Frame>
      </CandidatePortalProvider>
    </CandidateInterviewsProvider>
  );
}
