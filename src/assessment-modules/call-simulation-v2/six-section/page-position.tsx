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
  "Results",
] as const;

/** Zero-based page index, 0 (Welcome) to 9 (Results). */
export type CallSimulationPage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** A call's page: its welcome while waiting to start, then its incident log. */
export function callPage(callNumber: 0 | 1 | 2, onWelcome: boolean): CallSimulationPage {
  return (3 + callNumber * 2 + (onWelcome ? 0 : 1)) as CallSimulationPage;
}

export function CallSimulationPagePosition({ page }: { page: CallSimulationPage }) {
  const cards = [
    { kind: "previous", label: "Previous page", name: CALL_SIMULATION_PAGES[page - 1] ?? "Start of assessment" },
    { kind: "current", label: "You are here", name: CALL_SIMULATION_PAGES[page] },
    { kind: "next", label: "Next page", name: CALL_SIMULATION_PAGES[page + 1] ?? "Assessment complete" },
  ] as const;
  return (
    <nav aria-label="Your place in the assessment" className="bg-background px-5 py-5 sm:px-8 sm:py-6">
      <div className="mx-auto max-w-7xl rounded-xl border border-primary/20 bg-primary/5 px-4 py-4 sm:px-6 sm:py-5">
        <div className="mb-3 flex items-baseline gap-3">
          <strong className="text-sm font-semibold">Your assessment</strong>
          <small className="text-xs font-medium tabular-nums text-muted-foreground">
            Page {page + 1} of {CALL_SIMULATION_PAGES.length}
          </small>
        </div>
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {cards.map(({ kind, label, name }) => {
            const current = kind === "current";
            return (
              <li
                key={kind}
                aria-current={current ? "page" : undefined}
                className={`min-w-0 rounded-md border px-3 py-3 sm:px-4 ${current ? "order-first border-primary bg-primary text-primary-foreground sm:order-none" : "border-border bg-card"}`}
              >
                <p className={`text-[11px] font-medium ${current ? "text-primary-foreground/85" : "text-muted-foreground"}`}>{label}</p>
                <strong className={`mt-0.5 block break-words text-xs font-semibold leading-5 sm:text-sm ${current ? "text-primary-foreground" : "text-muted-foreground"}`}>
                  {name}
                </strong>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

/**
 * Pages 1-6 in the shared preparation tray, so Call Simulation's preparation
 * looks like the other assessments'. Read-only: each page carries its own
 * CTRL-worded actions, and practice cannot be skipped.
 */
export function CallSimulationPreparationTray({ page }: { page: CallSimulationPage }) {
  return (
    <PreparationTray
      steps={CALL_SIMULATION_PAGES}
      current={page}
      countLabel="Page"
      ariaLabel="Your place in the assessment"
    />
  );
}
