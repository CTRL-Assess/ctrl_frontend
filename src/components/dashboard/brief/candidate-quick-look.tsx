"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, ChevronLeft, ChevronRight, Copy, X } from "lucide-react";
import { PointList } from "@/assessments/plugins/report/points";
import { AssessmentMark, BriefBar, BriefFlag, StagePill } from "@/components/dashboard/brief/brief-ui";
import { CandidateFlag, OverallScore, scoreText } from "@/components/dashboard/brief/candidate-row-parts";
import { QuickNotes } from "@/components/dashboard/brief/candidate-notes";
import { headerMainClass, quickIconButton } from "@/components/dashboard/brief/page-header";
import { CandidateMessagesButton } from "@/components/dashboard/messages/candidate-messages-button";
import { SheetOverlay } from "@/components/ui/sheet";
import type { CandidateRow } from "@/lib/hiring-manager/candidate-rows";
import { countErrors, errorsIn } from "@/lib/hiring-manager/report-facts";
import { pointsFrom, type ReportPoint } from "@/lib/hiring-manager/report-points";
import { INTERVIEW_STAGES, interviewDetail, interviewStage } from "@/lib/interviews/progress";
import { cn } from "@/lib/utils";

const listed = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** Their best point, and the one most worth asking about. */
function mainPoints({ scores }: CandidateRow): (ReportPoint & { from: string })[] {
  const points = [...scores]
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .flatMap(({ name, result }) => pointsFrom(result?.metrics?.insights).map((point) => ({ ...point, from: name })));
  // Errors are listed already, so the point to explore is something else if there is something else.
  const weak = points.filter(({ tone }) => tone !== "good").reverse();
  const explore = weak.find(({ tone, id }) => tone === "bad" && !id.startsWith("flag-")) ?? weak.find(({ tone }) => tone === "weaker") ?? weak[0];
  return [points.find(({ tone }) => tone === "good"), explore].filter((point) => point !== undefined).map((point) => ({ ...point, question: undefined }));
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title} className="border-t border-border py-5 first:border-t-0 first:pt-0"><h3 className="mb-3 font-semibold">{title}</h3>{children}</section>;
}

export function CopyEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [email]);
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0 break-all">{email}</span>
      <button type="button" onClick={() => void navigator.clipboard.writeText(email).then(() => setCopied(true), () => {})} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[hsl(var(--brief-button-border))] bg-card px-3 text-[0.875rem] font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {copied ? <Check className="h-4 w-4 text-success" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        <span role="status">{copied ? "Copied" : "Copy"}</span><span className="sr-only"> email address</span>
      </button>
    </div>
  );
}

/**
 * One person's results over the list. It has no way to pass or reject, so
 * nobody is decided from a glance. The full evidence is one click away.
 */
export function CandidateQuickLook({ rows, id, onChange, hrefFor, interviewsOn, standing }: {
  rows: readonly CandidateRow[];
  /** Null while it's closed. */
  id: string | null;
  onChange: (id: string | null) => void;
  hrefFor: (candidate: CandidateRow) => string;
  interviewsOn: boolean;
  /** Where they are, as the list says it. */
  standing: (candidate: CandidateRow) => { main: string; more?: ReactNode };
}) {
  const at = rows.findIndex((candidate) => candidate.id === id);
  const candidate = rows[at];
  // Kept while it slides away, so it doesn't empty first.
  const last = useRef(candidate);
  if (candidate) last.current = candidate;
  const shown = candidate ?? last.current;

  const move = (by: number) => {
    const next = rows[at + by];
    if (!next) return;
    onChange(next.id);
    document.getElementById(`candidate-${next.id}`)?.scrollIntoView({ block: "nearest" });
  };
  const latest = useRef(move);
  latest.current = move;
  const open = Boolean(candidate);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const from = event.target as HTMLElement;
      // Their messages are open on top of it.
      if (content.current && from.closest?.("[role=dialog]") && !content.current.contains(from)) return;
      if (from.closest?.("input, textarea, select, [role=listbox], [role=menu], [role=combobox]")) return;
      event.preventDefault();
      latest.current(event.key === "ArrowUp" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!shown) return null;
  const errors = shown.scores.flatMap(({ name, result }) => {
    const found = result ? errorsIn(result) : null;
    return found?.errors.length ? [{ name, ...found }] : [];
  });
  const missed = shown.scores.filter(({ metStandard }) => metStandard === false).map(({ name }) => name.toLowerCase());
  const points = mainPoints(shown);
  const place = standing(shown);
  const step = (by: number, label: string, Icon: typeof ChevronLeft) => {
    const other = rows[at + by];
    return <button type="button" aria-disabled={!other} onClick={() => move(by)} aria-label={other ? `${label}, ${other.name}` : label} className={quickIconButton}><Icon className="h-5 w-5" aria-hidden="true" /></button>;
  };
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onChange(null)}>
      <Dialog.Portal>
        <SheetOverlay className="print:hidden" />
        <Dialog.Content
          ref={content}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // Not if they've already moved on to something else.
            if (last.current && (document.activeElement === document.body || !document.activeElement)) document.getElementById(`candidate-${last.current.id}`)?.focus();
          }}
          className="ctrl-slide fixed inset-y-0 right-0 z-50 flex w-[27rem] max-w-full flex-col border-l border-border bg-card text-card-foreground shadow-[0_0_3rem_rgb(0_0_0/0.16)] focus:outline-none print:hidden"
        >
          <div className="shrink-0 border-b border-border px-6 pb-5 pt-3">
            <div className="-mx-2 mb-2 flex items-center justify-between text-[0.9375rem] text-muted-foreground">
              <div role="group" aria-label="People in this list" className="flex items-center">
                {step(-1, "Previous", ChevronLeft)}
                <span className="px-1 font-medium tabular-nums">{at === -1 ? "" : `${at + 1} of ${rows.length}`}</span>
                {step(1, "Next", ChevronRight)}
              </div>
              <Dialog.Close className={quickIconButton} aria-label="Close"><X className="h-5 w-5" aria-hidden="true" /></Dialog.Close>
            </div>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Dialog.Title className="break-words text-[1.375rem] font-semibold leading-tight tracking-[-0.01em]">{shown.name}</Dialog.Title>
                <Dialog.Description className="mt-0.5 break-words text-[0.9375rem] text-muted-foreground">{shown.campaignName}, {shown.role}</Dialog.Description>
              </div>
              <OverallScore value={shown.overallScore} className="shrink-0 pt-0.5 text-[2.25rem]" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9375rem]">
              <StagePill stage={shown.stage}>{place.main}</StagePill>
              {place.more ? <span className="text-muted-foreground">{place.more}</span> : null}
              <CandidateMessagesButton key={shown.id} assignmentId={shown.id} />
            </div>
          </div>

          {/* Starts from the top for each person. */}
          <div key={shown.id} tabIndex={0} role="region" aria-label={`About ${shown.name}`} className="ctrl-swap min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <Part title="Scores">
              <ul className="space-y-3">
                {shown.scores.map((item) => {
                  const below = item.metStandard === false;
                  return (
                    <li key={item.name} className="grid grid-cols-[minmax(0,1fr)_7rem_2rem] items-center gap-3 text-[0.9375rem]">
                      <span className="flex items-center gap-2"><AssessmentMark name={item.name} /><span className="min-w-0">{item.name}</span></span>
                      {item.score === null
                        ? <span className="col-span-2 text-right text-muted-foreground">{scoreText(item)}</span>
                        : <><BriefBar value={item.score} below={below} /><span className={cn("text-right font-semibold tabular-nums", below && "text-destructive")}>{scoreText(item)}{below ? <span className="sr-only">, not passed</span> : null}</span></>}
                    </li>
                  );
                })}
              </ul>
            </Part>
            <Part title="To check">
              <div className="space-y-3 text-[0.9375rem]">
                {missed.length ? <BriefFlag tone="bad">Didn&apos;t pass {listed(missed)}</BriefFlag> : errors.length ? null : <CandidateFlag scores={shown.scores} />}
                {errors.map((found) => (
                  <div key={found.name}>
                    <p className="font-semibold"><BriefFlag tone={found.errors.every(({ minor }) => minor) ? "warn" : "bad"}>{countErrors(found)} in {found.name.toLowerCase()}</BriefFlag></p>
                    <ul className="mt-1 list-disc space-y-1 pl-10 marker:text-muted-foreground">{found.errors.map((error) => <li key={error.id} className="break-words">{error.label}</li>)}</ul>
                  </div>
                ))}
                {shown.scores.some(({ status }) => status === "completed") ? null : <p className="text-muted-foreground">Nothing has been marked yet.</p>}
              </div>
            </Part>
            {points.length ? <Part title="Strongest and weakest"><PointList points={points} /></Part> : null}
            {interviewsOn && shown.interview ? (
              <Part title="Interview"><p className="text-[0.9375rem]">{INTERVIEW_STAGES[interviewStage(shown.interview)]}{interviewDetail(shown.interview) ? <span className="text-muted-foreground">, {interviewDetail(shown.interview)}</span> : null}</p></Part>
            ) : null}
            <Part title="Notes"><QuickNotes candidateId={shown.id} /></Part>
            {shown.email ? <Part title="Email"><CopyEmail email={shown.email} /></Part> : null}
          </div>

          <div className="shrink-0 border-t border-border px-6 py-4">
            <Link href={hrefFor(shown)} className={cn(headerMainClass, "min-h-11 w-full")}>Open report<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
