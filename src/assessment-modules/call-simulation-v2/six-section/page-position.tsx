import { PreparationTray } from "../../shared/preparation-tray";

/**
 * "Your place in the assessment": the ten reference pages of Call
 * Simulation (page-position.mjs in the CTRL handover). Dialogs and the six
 * log sections are not pages. The position follows the view on screen, not
 * the persisted stage graph, which keeps its own numbering.
 */
export const CALL_SIMULATION_PAGES = [
  "Welcome",
  "Instructions",
  "Explore the incident log",
  "Practice call welcome",
  "Practice incident log",
  "Assessed call 1 welcome",
  "Assessed call 1 incident log",
  "Assessed call 2 welcome",
  "Assessed call 2 incident log",
  "Submission",
] as const;

/** Zero-based page index, 0 (Welcome) to 9 (Submission). */
export type CallSimulationPage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** A call's page: its welcome while waiting to start, then its incident log. */
export function callPage(callNumber: 0 | 1 | 2, onWelcome: boolean): CallSimulationPage {
  return (3 + callNumber * 2 + (onWelcome ? 0 : 1)) as CallSimulationPage;
}

/** The ten pages from the call one welcome on (index 5) belong to the assessed section. */
const FIRST_ASSESSED_PAGE = 5;

/**
 * Position strip for the assessed section, laid out like the shared
 * AssessmentPositionStrip the other assessments use, and counting only the
 * assessed pages ("Page 2 of 5"), as they do.
 */
export function CallSimulationPagePosition({ page }: { page: CallSimulationPage }) {
  const assessedCount = CALL_SIMULATION_PAGES.length - FIRST_ASSESSED_PAGE;
  const cards = [
    { kind: "previous", label: "Previous", name: CALL_SIMULATION_PAGES[page - 1] ?? "Start of assessment" },
    { kind: "current", label: "You are here", name: CALL_SIMULATION_PAGES[page] },
    { kind: "next", label: "Next", name: CALL_SIMULATION_PAGES[page + 1] ?? "Assessment complete" },
  ] as const;
  return (
    <nav aria-label="Your place in the assessment" className="bg-background px-5 py-5 sm:px-8 sm:py-6">
      <div className="mx-auto max-w-7xl rounded-xl border border-primary/20 bg-primary/5 px-4 py-4 sm:px-6 sm:py-5">
        <p className="mb-3 text-xs font-medium tabular-nums text-muted-foreground">
          Page {Math.max(1, page - FIRST_ASSESSED_PAGE + 1)} of {assessedCount}
        </p>
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {cards.map(({ kind, label, name }) => {
            const current = kind === "current";
            return (
              <li
                key={kind}
                aria-current={current ? "step" : undefined}
                className={`min-w-0 rounded-md border px-3 py-3 sm:px-4 ${current ? "order-first border-primary bg-primary text-primary-foreground sm:order-none" : "border-border bg-card"}`}
              >
                <span className={`block text-[11px] font-medium ${current ? "text-primary-foreground/85" : "text-muted-foreground"}`}>{label}</span>
                <span className={`mt-0.5 block break-words text-xs font-semibold leading-5 sm:text-sm ${current ? "text-primary-foreground" : "text-muted-foreground"}`}>
                  {name}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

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
