"use client";

import { Check } from "lucide-react";
import { TrackedAssessmentShell } from "../../shared/tracked-assessment-shell";
import type { LaunchEnvelope } from "../../types";
import { SixSectionCallRunner } from "./call-runner";
import { emptyLog, submissionFor, type CallLog, type SixSectionCall } from "./model";

export type SixSectionContent = { scenarios: SixSectionCall[] };
export type SixSectionState = { logs: CallLog[] };

/**
 * The assessed section of 2.0.0: a briefing, one stage per call (each with
 * its own welcome, confirmation, countdown and fresh log), then submission.
 * Earlier logs stay locked. Stage indexes follow the backend stage graph:
 * 0 briefing, 1..n calls, n+1 review, n+2 completion.
 */
export function SixSectionAssessed({ launch }: { launch: LaunchEnvelope<SixSectionContent> }) {
  const calls = launch.content.scenarios;
  const reviewStage = calls.length + 1;
  return (
    <TrackedAssessmentShell<SixSectionContent, SixSectionState>
      launch={launch}
      title="Call Simulation Assessment"
      presentation="redesign"
      restartNoun="call"
      initialState={(content) => ({ logs: content.scenarios.map(emptyLog) })}
      validateStage={(stageIndex, state) => {
        if (stageIndex >= 1 && stageIndex <= calls.length) {
          const log = state.logs[stageIndex - 1];
          if (!log?.completed) return "Listen to the whole call. You can continue once the log has closed.";
        }
        return null;
      }}
      canManuallyAdvance={() => true}
      continueLabel={(stageIndex) =>
        stageIndex === 0
          ? "Continue to assessed call 1"
          : stageIndex < calls.length
            ? `Continue to assessed call ${stageIndex + 1}`
            : stageIndex === calls.length
              ? "Continue to submission"
              : "Submit assessment"
      }
      buildSubmission={(state) => ({ scenarios: state.logs.map(submissionFor) })}
      renderStage={({ stageIndex, state, setState }) => {
        if (stageIndex === 0) {
          return (
            <section className="rounded-xl border border-primary/20 bg-primary/5 p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Monitoring active</p>
              <h1 className="mt-2 text-2xl font-semibold">Two assessed calls</h1>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">
                Each call opens with its own instructions. When you confirm you are ready, a five-second countdown runs and the
                call plays once. Record relevant information in the incident log while you listen. After the call there is one
                minute to review your entries, then the log locks. Each call has a fresh log.
              </p>
            </section>
          );
        }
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
              onLogChange={(log) => {
                const logs = [...state.logs];
                logs[index] = log;
                setState({ ...state, logs });
              }}
            />
          );
        }
        if (stageIndex === reviewStage) {
          return (
            <section className="rounded-xl border border-primary/20 bg-primary/5 p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Submission</p>
              <h1 className="mt-2 text-2xl font-semibold">Both calls are recorded</h1>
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
              <p className="mt-4 text-sm text-muted-foreground">Your logs are marked after submission. No result is shown here.</p>
            </section>
          );
        }
        return null;
      }}
    />
  );
}
