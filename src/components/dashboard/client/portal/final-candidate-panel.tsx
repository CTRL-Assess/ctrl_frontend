"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { AssessmentMark, BriefBar, BriefFlag } from "@/components/dashboard/brief/brief-ui";
import { CopyEmail, Part, quickIconButton } from "@/components/dashboard/brief/candidate-quick-look";
import { OverallScore } from "@/components/dashboard/brief/candidate-row-parts";
import { headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { AddNote, CandidateNote } from "@/components/dashboard/candidate-note";
import { StepPill } from "@/components/dashboard/client/portal/client-ui";
import { SheetOverlay } from "@/components/ui/sheet";
import { useClientPortal } from "@/context/client-portal-provider";
import { useCandidateNotes } from "@/hooks/use-candidate-notes";
import { type FinalScores, useFinalScores } from "@/hooks/use-final-scores";
import { isAbandonedAssessmentResult } from "@/lib/assessment-result-status";
import { currentStep, historyLabel, stepDate, stepNote, timeAtStep, waitingTooLong } from "@/lib/client/final-candidates";
import { NOT_PROCEEDING_REASONS, type HiringStep } from "@/lib/hiring-steps";
import { amount, finite, resultId, resultName } from "@/lib/hiring-manager/report-facts";
import type { ClientSharedCandidate } from "@/types/client-portal";
import { cn } from "@/lib/utils";

const textButton = "inline-flex min-h-9 items-center rounded-md text-[0.9375rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60";

/** The one thing to do next. After that there's nothing left to do. */
export const NEXT_STEP: Partial<Record<HiringStep, { to: HiringStep; label: string }>> = {
  passed_on: { to: "checks_in_progress", label: "Start checks" },
  checks_in_progress: { to: "hired", label: "Mark as hired" },
};
const TAKE_BACK: Partial<Record<HiringStep, { to: HiringStep; label: string }>> = {
  checks_in_progress: { to: "passed_on", label: "Stop checks" },
  hired: { to: "checks_in_progress", label: "Undo hired" },
  not_proceeding: { to: "checks_in_progress", label: "Reopen" },
};

/**
 * One final candidate over the list, with everything recruitment does for them.
 * They stay on that person after a step, wherever it moves them in the list.
 */
export function FinalCandidatePanel({ people, id, onChange, onStep, onStop, onMessage, busy, error, paused }: {
  /** In the order the arrows go through them. */
  people: readonly ClientSharedCandidate[];
  /** Null while it's closed. */
  id: string | null;
  onChange: (id: string | null) => void;
  onStep: (candidate: ClientSharedCandidate, to: HiringStep) => void;
  /** Asks why they aren't proceeding. */
  onStop: (candidate: ClientSharedCandidate) => void;
  onMessage: (candidate: ClientSharedCandidate) => void;
  busy: boolean;
  error: string | null;
  /** A pop-up is open over it, so leave the arrow keys alone. */
  paused: boolean;
}) {
  const { can } = useClientPortal();
  const at = people.findIndex(({ documentId }) => documentId === id);
  const candidate = people[at];
  // Kept while it slides away, so it doesn't empty first.
  const last = useRef(candidate);
  if (candidate) last.current = candidate;
  const shown = candidate ?? last.current;
  const open = Boolean(candidate);
  const { scores, error: scoresError, reload } = useFinalScores(can("reports") && candidate ? candidate.documentId : null);

  const move = (by: number) => {
    const next = people[at + by];
    if (!next) return;
    onChange(next.documentId);
    document.getElementById(`candidate-${next.documentId}`)?.scrollIntoView({ block: "nearest" });
  };
  const latest = useRef(move);
  latest.current = move;
  useEffect(() => {
    if (!open || paused) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if ((event.target as HTMLElement).closest?.("input, textarea, select, [role=listbox], [role=menu], [role=combobox]")) return;
      event.preventDefault();
      latest.current(event.key === "ArrowUp" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, paused]);

  if (!shown) return null;
  const step = currentStep(shown);
  const next = NEXT_STEP[step];
  const back = TAKE_BACK[step];
  const note = stepNote(shown);
  const goTo = (by: number, label: string, Icon: typeof ChevronLeft) => {
    const other = people[at + by];
    return <button type="button" aria-disabled={!other} onClick={() => move(by)} aria-label={other ? `${label}, ${other.candidateName}` : label} className={quickIconButton}><Icon className="h-5 w-5" aria-hidden="true" /></button>;
  };

  return (
    <Dialog.Root open={open} onOpenChange={(stay) => !stay && onChange(null)}>
      <Dialog.Portal>
        <SheetOverlay className="print:hidden" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // Not if they've already moved on to something else.
            if (last.current && (document.activeElement === document.body || !document.activeElement)) document.getElementById(`candidate-${last.current.documentId}`)?.focus();
          }}
          className="ctrl-slide fixed inset-y-0 right-0 z-50 flex w-[29rem] max-w-full flex-col border-l border-border bg-card text-card-foreground shadow-[0_0_3rem_rgb(0_0_0/0.16)] focus:outline-none print:hidden"
        >
          <div className="shrink-0 border-b border-border px-5 pb-4 pt-3 sm:px-6">
            <div className="-mx-2 mb-2 flex items-center justify-between text-[0.9375rem] text-muted-foreground">
              <div role="group" aria-label="People in this list" className="flex items-center">
                {goTo(-1, "Previous", ChevronLeft)}
                <span className="px-1 font-medium tabular-nums">{at === -1 ? "" : `${at + 1} of ${people.length}`}</span>
                {goTo(1, "Next", ChevronRight)}
              </div>
              <Dialog.Close className={quickIconButton} aria-label="Close"><X className="h-5 w-5" aria-hidden="true" /></Dialog.Close>
            </div>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Dialog.Title className="break-words text-[1.375rem] font-semibold leading-tight tracking-[-0.01em]">{shown.candidateName}</Dialog.Title>
                <Dialog.Description className="mt-0.5 break-words text-[0.9375rem] text-muted-foreground">{shown.role}, {shown.campaignName}</Dialog.Description>
              </div>
              {scores && finite(scores.compositeScore) !== null ? <OverallScore value={Math.round(scores.compositeScore!)} className="shrink-0 pt-0.5 text-[2.25rem]" /> : null}
            </div>
            <div className="mt-3 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-[0.9375rem]">
              <span role="status"><StepPill step={step} /></span>
              {waitingTooLong(shown) ? <BriefFlag tone="warn">{timeAtStep(shown)}</BriefFlag> : <span className="text-muted-foreground">{timeAtStep(shown)}</span>}
              {back ? <button type="button" disabled={busy} onClick={() => onStep(shown, back.to)} className={cn(textButton, "ml-auto")}>{back.label}</button> : null}
            </div>
            {note ? <p className="mt-0.5 break-words text-[0.9375rem] text-muted-foreground">{note}</p> : null}
          </div>

          {/* Starts from the top for each person. */}
          <div key={shown.documentId} tabIndex={0} role="region" aria-label={`About ${shown.candidateName}`} className="ctrl-swap min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6">
            {can("reports") ? <Part title="Scores"><Scores scores={scores} error={scoresError} onRetry={() => void reload()} /></Part> : null}
            <Part title="History">
              <ol aria-label="History" className="space-y-3">
                {shown.steps.map((record, index) => (
                  <li key={record.at + record.step} className="relative pl-5 text-[0.9375rem]">
                    <span aria-hidden="true" className={cn("absolute left-0 top-[0.45rem] h-2 w-2 rounded-full", index === shown.steps.length - 1 ? "bg-primary" : "bg-[hsl(var(--brief-track))]")} />
                    <span className="font-medium">{historyLabel(record, index)}</span>
                    <span className="block text-muted-foreground">{[record.reason && NOT_PROCEEDING_REASONS[record.reason], record.by, stepDate(record)].filter(Boolean).join(", ")}</span>
                  </li>
                )).reverse()}
              </ol>
            </Part>
            <Part title="Notes"><RecruitmentNotes candidateId={shown.documentId} /></Part>
            {shown.candidateEmail ? <Part title="Email"><CopyEmail email={shown.candidateEmail} /></Part> : null}
          </div>

          <div className="shrink-0 border-t border-border px-5 py-4 sm:px-6">
            {error ? <p role="alert" className="mb-3 text-[0.9375rem] text-destructive">{error}</p> : null}
            <div className="flex flex-wrap gap-2.5">
              {next ? <Action main disabled={busy} onClick={() => onStep(shown, next.to)}>{busy ? "Saving…" : next.label}</Action> : null}
              <Action disabled={!shown.candidateEmail} onClick={() => onMessage(shown)}>Send message</Action>
              {next ? <Action disabled={busy} onClick={() => onStop(shown)}>Not proceeding</Action> : null}
            </div>
            {shown.candidateEmail ? null : <p className="mt-2 text-[0.875rem] text-muted-foreground">We don&apos;t have an email address for this candidate.</p>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Action({ main = false, disabled, onClick, children }: { main?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" disabled={disabled} onClick={onClick} className={cn(main ? headerMainClass : headerQuietClass, "min-h-11 flex-1 whitespace-nowrap px-3", main && "basis-full")}>{children}</button>;
}

/** Overall, then a bar for each. What's behind them stays with the hiring manager. */
function Scores({ scores, error, onRetry }: { scores: FinalScores | null; error: string | null; onRetry: () => void }) {
  if (!scores) {
    return error ? (
      <div role="alert" className="text-[0.9375rem]"><p className="text-destructive">{error}</p><button type="button" onClick={onRetry} className={textButton}>Try again</button></div>
    ) : <p role="status" className="text-[0.9375rem] text-muted-foreground">Loading scores…</p>;
  }
  if (!scores.results.length) return <p className="text-[0.9375rem] text-muted-foreground">There are no scores yet.</p>;
  return (
    <>
      <ul aria-label="Scores" className="space-y-3">
        {scores.results.map((result) => {
          const name = resultName(result);
          const score = finite(result.numericScore);
          return (
            <li key={resultId(result)} className="grid grid-cols-[minmax(6.75rem,1fr)_minmax(2rem,7rem)_2.25rem] items-center gap-3 text-[0.9375rem]">
              <span className="flex items-center gap-2"><AssessmentMark name={name} /><span className="min-w-0">{name}</span></span>
              {score === null
                ? <span className="col-span-2 text-right text-muted-foreground">{isAbandonedAssessmentResult(result.assessmentStatus) ? "Abandoned" : "No score yet"}</span>
                : <><BriefBar value={score} /><span className="text-right font-semibold tabular-nums">{amount(score)}</span></>}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[0.875rem] text-muted-foreground">
        {finite(scores.compositeScore) === null ? "They get an overall score once every assessment is marked. " : "Out of 100. "}
        Scores aren&apos;t a recommendation to hire.
      </p>
    </>
  );
}

const NOTES_SHOWN = 3;

function RecruitmentNotes({ candidateId }: { candidateId: string }) {
  const { notes, error, reload, add, edit } = useCandidateNotes("client", candidateId, 250);
  const [all, setAll] = useState(false);
  const shown = all ? notes : notes?.slice(0, NOTES_SHOWN);
  return (
    <>
      <p className="-mt-2 mb-3 text-[0.875rem] text-muted-foreground">Hiring managers and recruitment can both read these. Don&apos;t write down what a background check found.</p>
      <AddNote onAdd={add} draftFor={candidateId} />
      {error && !notes ? <div role="alert" className="mt-4 text-[0.9375rem]"><p className="text-destructive">{error}</p><button type="button" onClick={() => void reload()} className={textButton}>Try again</button></div> : null}
      {!notes && !error ? <p role="status" className="mt-4 text-[0.9375rem] text-muted-foreground">Loading notes…</p> : null}
      {shown?.length ? (
        <ul aria-label="Notes" className="mt-5">
          {shown.map((note) => <CandidateNote key={note.createdAt + note.authorName} note={note} onEdit={edit} onReload={() => void reload()} className="border-t border-border py-4 last:pb-0" />)}
        </ul>
      ) : null}
      {notes && notes.length > NOTES_SHOWN && !all ? <button type="button" onClick={() => setAll(true)} className={cn(textButton, "mt-2")}>Show all {notes.length} notes</button> : null}
    </>
  );
}
