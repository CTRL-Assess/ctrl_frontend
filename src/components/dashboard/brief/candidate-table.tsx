"use client";

import Link from "next/link";
import { useState, type MouseEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Mail, RotateCw } from "lucide-react";
import { briefTable, StagePill } from "@/components/dashboard/brief/brief-ui";
import { CandidateQuickLook } from "@/components/dashboard/brief/candidate-quick-look";
import { CandidateFlag, OverallScore } from "@/components/dashboard/brief/candidate-row-parts";
import { CandidateMessagesButton } from "@/components/dashboard/messages/candidate-messages-button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { candidateReportHref, describeScores, STAGE_NAME, type CandidateRow } from "@/lib/hiring-manager/candidate-rows";
import { HIRING_STEP_LABELS, hiringStepDetail } from "@/lib/hiring-steps";
import { INTERVIEW_STAGES, interviewDetail, interviewStage } from "@/lib/interviews/progress";
import { cn } from "@/lib/utils";

const CANDIDATE_SORTS = ["finished", "name", "score"] as const;
type SortBy = (typeof CANDIDATE_SORTS)[number];
export type CandidateSort = { by: SortBy; reversed: boolean };
export const FIRST_FINISHED: CandidateSort = { by: "finished", reversed: false };

/** In the address as "score", or "-score" the other way round. */
export const sortToText = ({ by, reversed }: CandidateSort) => `${reversed ? "-" : ""}${by}`;
export function sortFromText(text: string | null): CandidateSort {
  const by = CANDIDATE_SORTS.find((one) => one === text?.replace(/^-/, ""));
  return by ? { by, reversed: text!.startsWith("-") } : FIRST_FINISHED;
}

/** People without a score or a finish date stay at the end, whichever way round it is. */
export function sortCandidates(rows: readonly CandidateRow[], { by, reversed }: CandidateSort) {
  const way = reversed ? -1 : 1;
  return [...rows].sort((a, b) => {
    if (by === "name") return a.name.localeCompare(b.name) * way;
    const [one, other] = by === "score" ? [a.overallScore, b.overallScore] : [a.finishedAt, b.finishedAt];
    if (one === null || other === null) return Number(one === null) - Number(other === null) || a.name.localeCompare(b.name);
    // Best score first, but first to finish first.
    return (typeof one === "number" ? (other as number) - one : one.localeCompare(other as string)) * way;
  });
}

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

/** Where someone is, and the latest on it. */
function standing(candidate: CandidateRow, interviewsOn: boolean, rejectionEmailsOn: boolean): { main: string; more?: ReactNode } {
  const { hiring, interview, rejectionEmail, stage } = candidate;
  const finished = candidate.finishedAt ? `Finished ${date.format(new Date(candidate.finishedAt))}` : undefined;
  switch (stage) {
    case "passed":
      return hiring && hiring.step !== "passed_on"
        ? { main: HIRING_STEP_LABELS[hiring.step], more: hiringStepDetail(hiring) }
        : { main: "Passed on", more: hiring ? "Waiting for recruitment" : undefined };
    case "rejected":
      return {
        main: "Rejected",
        more: !rejectionEmail
          ? rejectionEmailsOn ? "Not told yet" : undefined
          : rejectionEmail.status === "failed"
            ? <span className="text-destructive">The email didn&apos;t arrive.</span>
            : rejectionEmail.status === "sending"
              ? "Email waiting to send"
              : `Emailed ${date.format(new Date(rejectionEmail.sentAt))}`,
      };
    case "decide":
    case "interview":
      return interviewsOn
        ? { main: INTERVIEW_STAGES[interviewStage(interview)], more: interviewDetail(interview) ?? finished }
        : { main: STAGE_NAME[stage], more: finished };
    case "doing":
      return { main: "Doing assessments", more: describeScores(candidate.scores) };
    default:
      return { main: STAGE_NAME[stage] };
  }
}

function SortHeading({ by, sort, onSort, children, className }: { by: SortBy; sort?: CandidateSort; onSort?: (sort: CandidateSort) => void; children: ReactNode; className?: string }) {
  if (!sort || !onSort) return <th scope="col" role="columnheader" className={cn(briefTable.head, className)}>{children}</th>;
  const chosen = sort.by === by;
  // Scores run from the best down, so they read the other way round.
  const falling = (by === "score") !== sort.reversed;
  const Arrow = falling ? ArrowDown : ArrowUp;
  return (
    <th scope="col" role="columnheader" aria-sort={chosen ? (falling ? "descending" : "ascending") : undefined} className={cn(briefTable.head, className)}>
      <button
        type="button"
        onClick={() => onSort({ by, reversed: chosen && !sort.reversed })}
        className={cn("-mx-1.5 inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", chosen && "text-foreground")}
      >
        {children}
        <Arrow className={cn("h-3.5 w-3.5", !chosen && "opacity-0")} aria-hidden="true" />
      </button>
    </th>
  );
}

const rowButton = "relative z-10 inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[hsl(var(--brief-button-border))] bg-card px-3 text-[0.875rem] font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11";

/** Sends the same email again, for one that didn't arrive. */
function TryAgain({ candidate, onRetry }: { candidate: CandidateRow; onRetry: (candidate: CandidateRow) => Promise<void> }) {
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    if (sending) return;
    setSending(true);
    setProblem(null);
    try {
      await onRetry(candidate);
      toast({ title: `We're sending ${candidate.name}'s email again.` });
      // This button goes once the list reloads, so don't lose their place.
      document.getElementById(`candidate-${candidate.id}`)?.focus();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "We couldn't send the email again.");
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="max-w-[12rem] shrink-0 text-right">
      <button type="button" aria-disabled={sending} onClick={() => void send()} className={rowButton}>
        <RotateCw className="h-4 w-4" aria-hidden="true" />{sending ? "Sending…" : "Try again"}<span className="sr-only"> to email {candidate.name}</span>
      </button>
      {problem ? <p role="alert" className="mt-1 break-words text-[0.875rem] text-destructive">{problem}</p> : null}
    </div>
  );
}

/** Only where there's room to keep the list in view beside it. */
const roomForQuickLook = () => window.matchMedia("(min-width: 768px) and (hover: hover)").matches;

/**
 * Everyone in a list. Choosing someone opens a quick look beside it. On a
 * phone, or in a new tab, it goes straight to their report.
 */
export function CandidateTable({ rows, interviewsOn, rejectionEmailsOn = false, showCampaign, sort, onSort, selected, onSelect, onEmail, onRetry, from }: {
  rows: readonly CandidateRow[];
  interviewsOn: boolean;
  /** Whether they can tell people they've rejected. */
  rejectionEmailsOn?: boolean;
  showCampaign: boolean;
  /** Leave these out for a short list that's already in order. */
  sort?: CandidateSort;
  onSort?: (sort: CandidateSort) => void;
  selected?: ReadonlySet<string>;
  onSelect?: (candidates: readonly CandidateRow[], on: boolean) => void;
  /** Tells one rejected candidate. */
  onEmail?: (candidate: CandidateRow) => void;
  /** Sends a rejection email again if it didn't arrive. */
  onRetry?: (candidate: CandidateRow) => Promise<void>;
  /** Added to the report's address, so it knows where to go back to. */
  from?: string;
}) {
  const [looking, setLooking] = useState<string | null>(null);
  const hrefFor = (candidate: CandidateRow) => `${candidateReportHref(candidate)}${from ? `&from=${from}` : ""}`;
  const look = (event: MouseEvent, { id }: CandidateRow) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !roomForQuickLook()) return;
    event.preventDefault();
    setLooking(id);
  };
  const picked = rows.filter(({ id }) => selected?.has(id)).length;
  const { cell, head } = briefTable;
  return (
    <div className={briefTable.shell} data-quick-look-list>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Candidates table">
        <table role="table" className={briefTable.table}>
          <thead role="rowgroup">
            <tr role="row">
              {onSelect ? (
                <th scope="col" role="columnheader" className={cn(head, "w-12 !pr-0")}>
                  <Checkbox
                    checked={picked === 0 ? false : picked === rows.length ? true : "indeterminate"}
                    onCheckedChange={(on) => onSelect(rows, on === true)}
                    aria-label="Select everyone in this list"
                    className="block rounded border-input"
                  />
                </th>
              ) : null}
              <SortHeading by="name" sort={sort} onSort={onSort}>Candidate</SortHeading>
              <SortHeading by="score" sort={sort} onSort={onSort}>Overall</SortHeading>
              <th scope="col" role="columnheader" className={cn(head, "ctrl-list-score")}>To check</th>
              <SortHeading by="finished" sort={sort} onSort={onSort}>Where they are</SortHeading>
            </tr>
          </thead>
          <tbody role="rowgroup" className="[&>tr:last-child>*]:border-0">
            {rows.map((candidate) => {
              const { main, more } = standing(candidate, interviewsOn, rejectionEmailsOn);
              const untold = candidate.stage === "rejected" && !candidate.rejectionEmail;
              return (
                <tr key={`${candidate.campaignId}-${candidate.id}`} role="row" className={cn("ctrl-list-row relative transition-colors duration-150", selected?.has(candidate.id) || looking === candidate.id ? "bg-primary/10" : "[@media(hover:hover)]:hover:bg-muted/60")}>
                  {onSelect ? (
                    <td role="cell" className={cn(cell, "ctrl-list-pick !pr-0")}>
                      <label className="relative z-10 -mx-3 -my-2 flex h-11 w-11 cursor-pointer items-center justify-center">
                        <Checkbox
                          checked={selected?.has(candidate.id) ?? false}
                          onCheckedChange={(on) => onSelect([candidate], on === true)}
                          aria-label={`Select ${candidate.name}`}
                          className="rounded border-input"
                        />
                      </label>
                    </td>
                  ) : null}
                  <th scope="row" role="rowheader" className={cn(cell, "ctrl-list-name !py-4 font-normal")}>
                    <Link
                      prefetch={false}
                      id={`candidate-${candidate.id}`}
                      href={hrefFor(candidate)}
                      onClick={(event) => look(event, candidate)}
                      aria-current={looking === candidate.id ? "true" : undefined}
                      className="break-words font-semibold after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                    >
                      {candidate.name}
                    </Link>
                    <span className="block break-words text-[0.875rem] text-muted-foreground">
                      {showCampaign ? candidate.campaignName : candidate.sessionName}
                    </span>
                    <span className="ctrl-list-under mt-0.5 hidden text-[0.875rem]"><CandidateFlag scores={candidate.scores} /></span>
                    <CandidateMessagesButton assignmentId={candidate.id} className="relative z-10 mt-2" />
                  </th>
                  <td role="cell" className={cn(cell, "ctrl-list-overall")}><OverallScore value={candidate.overallScore} /></td>
                  <td role="cell" className={cn(cell, "ctrl-list-score")}><CandidateFlag scores={candidate.scores} /></td>
                  <td role="cell" className={cn(cell, "ctrl-list-status")}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <StagePill stage={candidate.stage}>{main}</StagePill>
                        {more ? <span className="mt-1 block break-words text-[0.875rem] text-muted-foreground">{more}</span> : null}
                      </div>
                      {untold && onEmail ? (
                        <button
                          type="button"
                          onClick={() => onEmail(candidate)}
                          className={rowButton}
                        >
                          <Mail className="h-4 w-4" aria-hidden="true" />Email<span className="sr-only"> {candidate.name}</span>
                        </button>
                      ) : null}
                      {onRetry && candidate.stage === "rejected" && candidate.rejectionEmail?.status === "failed" ? <TryAgain candidate={candidate} onRetry={onRetry} /> : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <CandidateQuickLook rows={rows} id={looking} onChange={setLooking} hrefFor={hrefFor} interviewsOn={interviewsOn} standing={(candidate) => standing(candidate, interviewsOn, rejectionEmailsOn)} />
    </div>
  );
}
