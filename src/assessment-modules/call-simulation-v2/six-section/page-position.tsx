import { PreparationTray } from "../../shared/preparation-tray";

/** The preparation steps, as the other assessments list theirs: the assessed calls are not in the tray. */
export const PREPARATION_STEPS = [
  "Welcome",
  "Instructions",
  "Explore the log",
  "Practice call",
  // Assessed call one's welcome: the step that gets the candidate ready,
  // as the other assessments end on their start step.
  "Ready to start",
] as const;

/** Forward labels for the first three steps, in the CTRL wording the pages used. */
const NEXT_LABELS = ["Next: instructions", "Next: explore the incident log", "Continue to practice"] as const;

/**
 * Preparation in the shared tray the other assessments use, with Back and
 * Next as in Typing. The two call steps (practice and Ready to start) keep
 * Next on the page, where it opens the "Are you ready?" check, and nothing
 * moves while the practice recording plays.
 */
export function CallSimulationPreparationTray({
  step,
  callRunning,
  goTo,
}: {
  step: number;
  callRunning: boolean;
  goTo: (step: 0 | 1 | 2 | 3 | 4) => void;
}) {
  if (callRunning) return <PreparationTray steps={PREPARATION_STEPS} current={step} />;
  return (
    <PreparationTray
      steps={PREPARATION_STEPS}
      current={step}
      nextLabel={NEXT_LABELS[step]}
      onBack={() => goTo(Math.max(0, step - 1) as 0 | 1 | 2 | 3)}
      onNext={() => goTo(Math.min(3, step + 1) as 1 | 2 | 3)}
      onJump={(index) => goTo(index as 0 | 1 | 2 | 3)}
    />
  );
}
