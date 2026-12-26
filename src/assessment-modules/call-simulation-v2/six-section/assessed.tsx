"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrackedAssessmentShell } from "../../shared/tracked-assessment-shell";
import type { LaunchEnvelope } from "../../types";
import { SixSectionCallRunner } from "./call-runner";
import { CALL_COPY, COMPLETE_COPY } from "./copy";
import { emptyLog, submissionFor, type CallLog, type SixSectionCall } from "./model";
import { AssessmentPositionStrip } from "../../shared/assessment-position-strip";

export type SixSectionContent = { scenarios: SixSectionCall[] };
export type SixSectionState = { logs: CallLog[] };

/**
 * Stage 0 (briefing) has no page of its own: it moves on to call one at once.
 * If saving that move fails (the shell shows why), the candidate can try
 * again instead of waiting on a spinner with no way forward.
 */
function SkipBriefing({ advance }: { advance: () => Promise<void> }) {
  const started = useRef(false);
  const mounted = useRef(true);
  const [failed, setFailed] = useState(false);
  const move = useCallback(async () => {
    setFailed(false);
    await advance();
    // Still here: the shell kept this stage because the save did not go through.
    if (mounted.current) setFailed(true);
  }, [advance]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void move();
  }, [move]);
  if (failed) {
    return (
      <section aria-labelledby="open-call-title" className="rounded-xl border border-border bg-card p-6">
        <h2 id="open-call-title" className="text-lg font-semibold">{CALL_COPY[1].title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">We couldn&apos;t open the call. Check your connection, then try again.</p>
        <Button type="button" className="mt-4 min-h-11 px-6" onClick={() => void move()}>Try again</Button>
      </section>
    );
  }
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span className="sr-only">{CALL_COPY[1].title}</span>
    </p>
  );
}

/** Leaves fullscreen before navigating, as the shell's own lock screen does. */
async function leaveTo(href: string) {
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
  window.location.href = href;
}

/**
 * An interrupted assessed call cannot be resumed or skipped (the guide: an
 * interruption is not completion). The platform's support and exit actions
 * are the way out; the organiser decides on a new attempt.
 */
const interruptedActions = (
  <div className="flex flex-wrap gap-2">
    <Button type="button" className="min-h-11 flex-1" onClick={() => void leaveTo("/candidate-dashboard/help-support")}>Open support</Button>
    <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={() => void leaveTo("/candidate-dashboard")}>Exit</Button>
  </div>
);

const ASSESSED_STEPS = [
  { id: "call-1", kind: "call", title: "Assessed call 1", assessed: true },
  { id: "call-2", kind: "call", title: "Assessed call 2", assessed: true },
  { id: "submission", kind: "review", title: "Submission", assessed: true },
] as const;

/**
 * The assessed section of 2.0.0: one stage per call (each with its own
 * welcome, confirmation, countdown and fresh log), then submission. Earlier
 * logs stay locked. Stage indexes follow the backend stage graph and are not
 * renumbered: 0 briefing, 1..n calls, n+1 review, n+2 completion. The
 * candidate sees CTRL's ten pages instead: the briefing is skipped, and the
 * welcome for call one was already confirmed in preparation when
 * `firstCallConfirmed` is set, so that call opens straight on its log. After
 * a reload the call shows its welcome again.
 */
export function SixSectionAssessed({
  launch,
  firstCallConfirmed = false,
}: {
  launch: LaunchEnvelope<SixSectionContent>;
  firstCallConfirmed?: boolean;
}) {
  const calls = launch.content.scenarios;
  const reviewStage = calls.length + 1;
  return (
    <TrackedAssessmentShell<SixSectionContent, SixSectionState>
      launch={launch}
      title="Call Simulation Assessment"
      presentation="redesign"
      accessibilityVariant="call-simulation"
      restartNoun="call"
      initialState={(content) => ({ logs: content.scenarios.map(emptyLog) })}
      validateStage={(stageIndex, state) => {
        if (stageIndex >= 1 && stageIndex <= calls.length) {
          const log = state.logs[stageIndex - 1];
          if (!log?.completed) return "Listen to the whole call. You can continue once the log has closed.";
        }
        return null;
      }}
      // Each call's Next sits in its countdown band once the log closes.
      // While the recording plays, the footer says when Next will appear.
      canManuallyAdvance={(stageIndex) => stageIndex > calls.length}
      showFooter={(stageIndex, state) =>
        stageIndex > calls.length || (stageIndex >= 1 && state.logs[stageIndex - 1]?.status === "playing")
      }
      footerNote={(stageIndex) =>
        stageIndex >= 1 && stageIndex <= calls.length ? "You can choose Next when the recording ends." : null
      }
      renderReceipt={(receipt) => (
        <section aria-labelledby="complete-title" className="rounded-xl border border-primary/20 bg-primary/5 p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-primary">{COMPLETE_COPY.eyebrow}</p>
          <h2 id="complete-title" className="mt-2 text-2xl font-semibold">{COMPLETE_COPY.title}</h2>
          <p className="mx-auto mt-3 max-w-xl leading-7 text-muted-foreground">{COMPLETE_COPY.detail}</p>
          <dl className="mx-auto mt-6 grid max-w-xl gap-3 border border-border bg-card p-4 text-left text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Receipt</dt>
              <dd className="font-mono">{receipt.receiptId}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Received</dt>
              <dd>{new Date(receipt.submittedAt).toLocaleString("en-GB")}</dd>
            </div>
          </dl>
          <Button className="mt-7 rounded-sm" onClick={() => { window.location.href = "/candidate-dashboard"; }}>
            Back to candidate portal
          </Button>
        </section>
      )}
      buildSubmission={(state) => ({ scenarios: state.logs.map(submissionFor) })}
      // The same strip as the other assessments: call one, call two,
      // submission. Call one's welcome was "Ready to start" in preparation.
      stageTitle={(stageIndex) => ASSESSED_STEPS[Math.min(Math.max(stageIndex, 1), calls.length + 1) - 1]?.title ?? null}
      renderPosition={(stageIndex) => (
        <AssessmentPositionStrip
          nodes={ASSESSED_STEPS}
          currentIndex={Math.min(Math.max(stageIndex, 1), calls.length + 1) - 1}
          appearance="soft"
        />
      )}
      renderStage={({ stageIndex, state, setState, advance, submit, isSubmitting }) => {
        if (stageIndex === 0) return <SkipBriefing advance={advance} />;
        if (stageIndex >= 1 && stageIndex <= calls.length) {
          const index = stageIndex - 1;
          const call = calls[index]!;
          return (
            <SixSectionCallRunner
              key={call.id}
              call={call}
              callNumber={index === 0 ? 1 : 2}
              media={launch.media}
              log={state.logs[index] ?? emptyLog(call)}
              autoStart={index === 0 && firstCallConfirmed}
              onLogChange={(log) => {
                const logs = [...state.logs];
                logs[index] = log;
                setState({ ...state, logs });
              }}
              // Call two's "Click here to finish the assessment" submits at
              // once: page 10 appears only when the server confirms it.
              onNext={() => void (index === calls.length - 1 ? submit() : advance())}
              nextBusy={index === calls.length - 1 && isSubmitting}
              interruptedActions={interruptedActions}
            />
          );
        }
        if (stageIndex === reviewStage) {
          return (
            <section className="rounded-xl border border-primary/20 bg-primary/5 p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Submission</p>
              <h1 className="mt-2 text-2xl font-semibold">You&apos;ve finished both calls</h1>
              <ul className="mt-5 space-y-3">
                {calls.map((call, index) => (
                  <li key={call.id} className="flex items-center gap-3 rounded-md border border-border bg-card px-4 py-3 text-sm">
                    <Check className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span className="font-medium">{call.title}</span>
                    <span className="ml-auto text-muted-foreground">
                      {state.logs[index]?.status === "interrupted" ? "Closed early" : "Locked"}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted-foreground">We mark your logs after you submit them. You won&apos;t see a result here.</p>
            </section>
          );
        }
        return null;
      }}
    />
  );
}
