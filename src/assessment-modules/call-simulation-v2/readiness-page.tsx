"use client";

import { useCallback } from "react";
import {
  AssessmentPreparationJourney,
  type ModulePreparation,
} from "../shared/assessment-preparation-journey";
import type { LaunchEnvelope } from "../types";
import { SixSectionAssessed, type SixSectionContent } from "./six-section/assessed";
import { SixSectionCallRunner } from "./six-section/call-runner";
import { CallWelcome } from "./six-section/call-welcome";
import { SOUND_CHECK } from "./six-section/copy";
import { emptyLog, type CallLog, type SixSectionPractice } from "./six-section/model";
import { callPage, CallSimulationPagePosition, type CallSimulationPage } from "./six-section/page-position";
import { CallSimulationInstructions, CallSimulationWelcome } from "./six-section/preparation-pages";
import { SixSectionWalkthrough } from "./six-section/walkthrough";

/** Welcome, instructions and walkthrough in the finalised CTRL wording. */
const preparation: ModulePreparation<SixSectionPractice, CallLog> = {
  header: { eyebrow: "CTRL / Call Simulation", tagline: "Listen, understand and record." },
  // The readiness dialog uses the approved sound-check wording (T18, T40).
  soundCheck: { label: SOUND_CHECK.label, confirmed: SOUND_CHECK.playing },
  renderPage: (stage, { headingRef, goTo, practice, media }) =>
    stage === 0 ? (
      <CallSimulationWelcome headingRef={headingRef} onNext={() => goTo(1)} />
    ) : stage === 1 ? (
      <CallSimulationInstructions headingRef={headingRef} practice={practice} media={media} onBack={() => goTo(0)} onNext={() => goTo(2)} />
    ) : (
      <SixSectionWalkthrough practice={practice} media={media} headingRef={headingRef} onFinish={() => goTo(3)} />
    ),
  // Pages 1-6 of 10: stage 3 holds the practice welcome and practice log.
  renderPosition: (stage, practiceState) => (
    <CallSimulationPagePosition
      page={stage === 3 ? callPage(0, ["idle", "briefing", "ready"].includes(practiceState.status)) : (stage === 4 ? 5 : stage) as CallSimulationPage}
    />
  ),
  // Page 6: confirming assessed call one starts the attempt, then the call.
  renderAssessedWelcome: ({ headingRef, begin, launching }) => (
    <CallWelcome id="assessed-call-1" callNumber={1} headingRef={headingRef} onConfirm={begin} busy={launching} />
  ),
};

/**
 * Call simulation (release 2.0.0): the six-section incident log from the
 * frozen CTRL handover. Written and spoken instructions, an explore
 * walkthrough, one practice call, then two assessed calls.
 */
export function CallSimulationReadinessPage({
  candidateSessionDocumentId,
  slug,
}: {
  candidateSessionDocumentId: string;
  slug: string;
}) {
  const createPracticeState = useCallback((practice: SixSectionPractice) => emptyLog(practice), []);
  return (
    <AssessmentPreparationJourney<SixSectionPractice, CallLog, SixSectionContent>
      candidateSessionDocumentId={candidateSessionDocumentId}
      slug={slug}
      preparation={preparation}
      accessibilityVariant="call-simulation"
      createPracticeState={createPracticeState}
      // An interrupted practice is closed but not complete: it goes back to its welcome.
      isPracticeComplete={(state) => state.status === "done"}
      renderPractice={(practice, state, setState, media, onComplete) => (
        <SixSectionCallRunner
          call={practice}
          callNumber={0}
          media={media}
          log={state}
          onLogChange={setState}
          onNext={onComplete}
          onRestartPractice={() => setState(emptyLog(practice))}
        />
      )}
      renderAssessment={(launch: LaunchEnvelope<SixSectionContent>, origin) => (
        <SixSectionAssessed launch={launch} firstCallConfirmed={origin === "started"} />
      )}
    />
  );
}
