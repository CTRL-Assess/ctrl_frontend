"use client";

import { useCallback } from "react";
import { AssessmentPreparationJourney } from "../shared/assessment-preparation-journey";
import type { LaunchEnvelope } from "../types";
import { SixSectionAssessed, type SixSectionContent } from "./six-section/assessed";
import { SixSectionCallRunner } from "./six-section/call-runner";
import { emptyLog, type CallLog, type SixSectionPractice } from "./six-section/model";
import { SixSectionInstructionMedia, SixSectionWalkthrough } from "./six-section/walkthrough";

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
      createPracticeState={createPracticeState}
      isPracticeComplete={(state) => state.completed}
      renderInstructionMedia={(practice, media, placement) => <SixSectionInstructionMedia practice={practice} media={media} placement={placement} />}
      renderExploration={(practice, media) => <SixSectionWalkthrough practice={practice} media={media} />}
      renderPractice={(practice, state, setState, media) => (
        <SixSectionCallRunner practice call={practice} media={media} log={state} onLogChange={setState} />
      )}
      renderAssessment={(launch: LaunchEnvelope<SixSectionContent>) => <SixSectionAssessed launch={launch} />}
    />
  );
}
