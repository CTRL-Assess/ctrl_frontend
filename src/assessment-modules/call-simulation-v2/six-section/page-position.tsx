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

/**
 * Preparation in the shared tray the other assessments use. Read-only: each
 * page carries its own CTRL-worded actions, and practice cannot be skipped.
 */
export function CallSimulationPreparationTray({ step }: { step: number }) {
  return <PreparationTray steps={PREPARATION_STEPS} current={step} />;
}
