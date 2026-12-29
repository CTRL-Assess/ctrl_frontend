"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useId, useMemo, useState } from "react";
import { Columns3 } from "lucide-react";
import { BriefPanel, BriefPanelChoices } from "@/components/dashboard/brief/brief-panel";
import { BriefCallout, BriefCard, BriefEmpty, BriefLoading, BriefRowLink, briefTable } from "@/components/dashboard/brief/brief-ui";
import { BriefUpdated } from "@/components/dashboard/brief/brief-updated";
import { CandidateFlag, CandidateScoreBars, OverallScore, scoreText } from "@/components/dashboard/brief/candidate-row-parts";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import { RejectionEmailPanel, type RejectedCandidate } from "@/components/dashboard/hiring-manager-rejection-emails";
import { NoRecruitmentNotice } from "@/components/dashboard/no-recruitment-notice";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { HIRING_STEP_LABELS, HIRING_STEPS, hiringStepDetail } from "@/lib/hiring-steps";
import { compareHref, compareSelectionBlocker, MAX_COMPARE, type CompareSelection } from "@/lib/hiring-manager/candidate-comparison";
import {
  buildCandidateRows,
  candidateReportHref,
  describeScores,
  notToldYet,
  type CandidateRow,
  type CandidateStage,
} from "@/lib/hiring-manager/candidate-rows";
import { INTERVIEW_STAGES, interviewDetail, interviewStage } from "@/lib/interviews/progress";
import { cn } from "@/lib/utils";

type Stage = CandidateStage | "everyone";
const STAGES: readonly { id: Stage; label: string }[] = [
  { id: "decide", label: "To decide" },
  { id: "interview", label: "Interviews" },
  { id: "passed", label: "Passed on" },
  { id: "rejected", label: "Rejected" },
  { id: "doing", label: "Doing assessments" },
  { id: "not_started", label: "Not started" },
  { id: "everyone", label: "Everyone" },
];
const STAGE_NAME: Record<CandidateStage, string> = {
  decide: "Waiting for your decision",
  interview: "Waiting for their interview",
  passed: "Passed on",
  rejected: "Rejected",
  doing: "Doing assessments",
  not_started: "Not started",
};

const SORTS = {
  finished: "Order they finished",
  name: "Name",
  score: "Overall score",
} as const;
type Sort = keyof typeof SORTS;

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Europe/London" });

/** Whether a rejected candidate knows, with a way to tell them if not. */
function RejectionEmailStatus({ email, onSend }: { email: CandidateRow["rejectionEmail"]; onSend: () => void }) {
  if (!email) {
    return (
      <div>
        <p>Not told yet</p>
        <Button variant="outline" className="mt-2" onClick={onSend}>Email candidate</Button>
      </div>
    );
  }
  if (email.status === "failed") {
    return (
      <p className="text-destructive">
        The email couldn&apos;t be delivered. To send another, change the decision on their report, then reject them again.
      </p>
    );
  }
  return <p>Emailed {date.format(new Date(email.sentAt))}</p>;
}

/** Where someone is once there's more to say than their scores. */
function Journey({ candidate, interviewsOn, onEmail }: { candidate: CandidateRow; interviewsOn: boolean; onEmail: () => void }) {
  const { hiring, hmDecision, interview } = candidate;
  if (!interviewsOn && hmDecision === "pending") return null;
  const steps = [
    interviewsOn
      ? { label: "Interview", value: INTERVIEW_STAGES[interviewStage(interview)], more: interviewDetail(interview) }
      : null,
    hmDecision === "approved"
      ? { label: "Your decision", value: "Passed on" }
      : hmDecision === "rejected"
        ? { label: "Your decision", value: "Rejected", more: <RejectionEmailStatus email={candidate.rejectionEmail} onSend={onEmail} /> }
        : null,
    hiring
      ? {
          label: "Recruitment",
          value: hiring.step === "passed_on" ? "Not picked up yet" : HIRING_STEP_LABELS[hiring.step],
          more: hiring.step === "passed_on" ? null : hiringStepDetail(hiring),
        }
      : null,
  ].filter((step) => step !== null);
  return (
    <ol aria-label="Where this candidate is" className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {steps.map(({ label, value, more }) => (
        <li key={label} className="min-w-0">
          <p className="text-[0.9375rem] text-muted-foreground">{label}</p>
          <p className="font-semibold">{value}</p>
          {more ? <div className="break-words text-[0.9375rem] text-muted-foreground">{more}</div> : null}
        </li>
      ))}
    </ol>
  );
}

export function HiringManagerCandidatesView() {
  return (
    <Suspense fallback={<BriefLoading label="Loading candidates…" />}>
      <Candidates />
    </Suspense>
  );
}

function Candidates() {
  const { campaignDetails: campaigns, error, hasRecruitment, interviewsOn, lastRefreshAt, loading, loadOverview } = useHiringManagerPortal();
  const asked = useSearchParams();
  const router = useRouter();
  const searchId = useId();
  const [chosenStage, setChosenStage] = useState<Stage | null>(STAGES.find(({ id }) => id === asked.get("stage"))?.id ?? null);
  const [campaign, setCampaign] = useState(asked.get("campaign") ?? "all");
  const [session, setSession] = useState("all");
  const [outcome, setOutcome] = useState(asked.get("outcome") ?? "all");
  const [interview, setInterview] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("finished");
  const [view, setView] = useState<"summary" | "table">("summary");
  /** Who is ticked when the email panel opens. Null while it's closed. */
  const [emailing, setEmailing] = useState<string[] | null>(null);
  // Kept across filter changes, so people from several searches can be ticked.
  const [comparing, setComparing] = useState<CompareSelection[]>([]);
  const compareBlocker = compareSelectionBlocker(comparing);

  const candidates = useMemo(() => buildCandidateRows(campaigns), [campaigns]);
  const campaignOptions = useMemo(
    () => [...new Map(candidates.map(({ campaignId, campaignName }) => [campaignId, campaignName]))].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
    [candidates],
  );
  const sessionOptions = useMemo(
    () => [...new Set(candidates.filter(({ campaignId }) => campaign === "all" || campaignId === campaign).map(({ sessionName }) => sessionName))].sort().map((value) => ({ value, label: value })),
    [campaign, candidates],
  );

  const matching = useMemo(() => {
    const wanted = search.trim().toLowerCase();
    return candidates.filter((candidate) =>
      (campaign === "all" || candidate.campaignId === campaign) &&
      (session === "all" || candidate.sessionName === session) &&
      (outcome === "all" || (outcome === "not_told" ? notToldYet(candidate) : candidate.hiring?.step === outcome)) &&
      (interview === "all" || interviewStage(candidate.interview) === interview) &&
      (!wanted || candidate.name.toLowerCase().includes(wanted) || (candidate.email ?? "").toLowerCase().includes(wanted)));
  }, [campaign, candidates, interview, outcome, search, session]);

  const counts = useMemo(() => {
    const result = { everyone: matching.length } as Record<Stage, number>;
    for (const { id } of STAGES) if (id !== "everyone") result[id] = matching.filter(({ stage }) => stage === id).length;
    return result;
  }, [matching]);
  // Opens on the people who need them, if there are any.
  const stage: Stage = chosenStage ?? (candidates.some((candidate) => candidate.stage === "decide") ? "decide" : "everyone");

  const shown = useMemo(() => {
    const rows = matching.filter((candidate) => stage === "everyone" || candidate.stage === stage);
    if (sort === "name") return rows.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "score") return rows.sort((a, b) => (b.overallScore ?? -1) - (a.overallScore ?? -1));
    return rows.sort((a, b) => (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~"));
  }, [matching, sort, stage]);

  const notTold: RejectedCandidate[] = useMemo(
    () => candidates.filter(notToldYet).map(({ id, name, campaignName, role }) => ({ id, name, campaign: campaignName, role })),
    [candidates],
  );

  const clearFilters = () => {
    setCampaign("all");
    setSession("all");
    setOutcome("all");
    setInterview("all");
    setSearch("");
  };
  /** In the address, so going back from a report returns to the same list. */
  const remember = (next: { stage?: Stage; campaign?: string }) => {
    const query = new URLSearchParams();
    const at = next.stage ?? chosenStage;
    const from = next.campaign ?? campaign;
    if (at) query.set("stage", at);
    if (from !== "all") query.set("campaign", from);
    const address = new URL(window.location.href);
    address.search = query.toString();
    window.history.replaceState(null, "", address);
  };
  const chooseStage = (next: Stage) => {
    setChosenStage(next);
    remember({ stage: next });
  };
  const toggleCompare = ({ id, campaignId }: CandidateRow, on: boolean) =>
    setComparing((current) => {
      const others = current.filter(({ candidateSessionId }) => candidateSessionId !== id);
      return on ? [...others, { candidateSessionId: id, campaignId }] : others;
    });

  const filtered = campaign !== "all" || session !== "all" || outcome !== "all" || interview !== "all" || search !== "";
  const firstLoad = lastRefreshAt === null && candidates.length === 0 && !error;
  /** Nothing has loaded, so don't say there's nobody. */
  const failed = Boolean(error) && candidates.length === 0;
  const checkbox = (candidate: CandidateRow) => (
    <label className="-ml-2.5 flex h-11 min-w-11 cursor-pointer items-center justify-center self-start">
      <Checkbox
        checked={comparing.some(({ candidateSessionId }) => candidateSessionId === candidate.id)}
        onCheckedChange={(on) => toggleCompare(candidate, on === true)}
        aria-label={`Select ${candidate.name} to compare`}
        className="h-[1.375rem] w-[1.375rem] rounded-[0.375rem] border-input"
      />
    </label>
  );

  return (
    <>
      <BriefPanel title="Candidates" lead="The number is the overall score out of 100. Scores aren't a recommendation to hire.">
        <BriefPanelChoices
          label="Show"
          value={stage}
          onChange={chooseStage}
          choices={STAGES.filter(({ id }) => id !== "interview" || interviewsOn).map((choice) => ({ ...choice, count: failed ? undefined : counts[choice.id] }))}
        />
      </BriefPanel>

      <div className="space-y-5">
        {error ? <HmErrorBanner>{error}</HmErrorBanner> : null}
        {hasRecruitment === false && candidates.some(({ hiring }) => hiring) ? <NoRecruitmentNotice /> : null}

        {notTold.length ? (
          <BriefCallout
            title={`${notTold.length} rejected ${notTold.length === 1 ? "candidate hasn't" : "candidates haven't"} been told yet`}
            action={
              <>
                <Button variant="outline" onClick={() => { clearFilters(); setOutcome("not_told"); setChosenStage("rejected"); }}>
                  Show {notTold.length === 1 ? "candidate" : "candidates"}
                </Button>
                <Button onClick={() => setEmailing(notTold.length === 1 ? [notTold[0]!.id] : [])}>
                  {notTold.length === 1 ? "Email candidate" : "Choose who to email"}
                </Button>
              </>
            }
          >
            Rejecting doesn&apos;t email anyone. Send the emails when you&apos;re ready.
          </BriefCallout>
        ) : null}

        <div className="grid gap-x-3.5 gap-y-4 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
          <div>
            <label htmlFor={searchId} className="mb-1.5 block text-[1rem] font-semibold">Find a name</label>
            <input
              id={searchId}
              type="search"
              autoComplete="off"
              placeholder="Name or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-12 w-full rounded-[0.625rem] border border-input bg-card px-3 text-[1rem] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <Filter label="Campaign" all="All campaigns" value={campaign} options={campaignOptions} onChange={(next) => { setCampaign(next); setSession("all"); remember({ campaign: next }); }} />
          <Filter label="Session" all="Any session" value={session} options={sessionOptions} onChange={setSession} />
          {interviewsOn ? (
            <Filter label="Interview" all="All interviews" value={interview} onChange={setInterview} options={Object.entries(INTERVIEW_STAGES).map(([value, label]) => ({ value, label }))} />
          ) : null}
          <Filter
            label="Outcome"
            all="Any outcome"
            value={outcome}
            onChange={(next) => { setOutcome(next); if (next !== "all") chooseStage("everyone"); }}
            options={[{ value: "not_told", label: "Rejected, not told yet" }, ...HIRING_STEPS.map((step) => ({ value: step, label: HIRING_STEP_LABELS[step] }))]}
          />
        </div>

        {firstLoad ? (
          <BriefLoading label="Loading candidates…" rows={4} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-semibold" role="status">
                {failed ? null : `${shown.length} ${shown.length === 1 ? "candidate" : "candidates"}`}
                {filtered ? (
                  <button type="button" onClick={clearFilters} className="ml-4 min-h-11 rounded-md font-semibold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Clear filters</button>
                ) : null}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor={`${searchId}-sort`} className="font-semibold">Sort by</label>
                <Select value={sort} onValueChange={(value) => setSort(value as Sort)}>
                  <SelectTrigger id={`${searchId}-sort`} className="h-11 w-[13rem] rounded-[0.625rem] bg-card"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(SORTS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                </Select>
                <div role="group" aria-label="Show as" className="flex rounded-[0.625rem] bg-[hsl(var(--brief-track))] p-1">
                  {(["summary", "table"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={view === option}
                      onClick={() => setView(option)}
                      className={cn("min-h-11 rounded-lg px-4 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", view === option ? "bg-card font-semibold text-foreground shadow-sm" : "text-muted-foreground")}
                    >
                      {option === "summary" ? "Summary" : "Table"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {shown.length === 0 ? (
              failed ? null : candidates.length === 0 ? (
                <BriefEmpty title="No candidates yet">Candidates show here once they join a session.</BriefEmpty>
              ) : (
                <BriefEmpty
                  title={filtered ? "No matches" : "Nobody here now"}
                  action={<Button variant="outline" onClick={() => { clearFilters(); chooseStage("everyone"); }}>Show everyone</Button>}
                >
                  {filtered ? "Change the filters, or clear them to see everyone." : "Choose another group to see more people."}
                </BriefEmpty>
              )
            ) : view === "table" ? (
              <CandidateTable rows={shown} checkbox={checkbox} />
            ) : (
              <BriefCard className="py-0 sm:py-0">
                <ul className="divide-y divide-border">
                  {shown.map((candidate) => {
                    const marked = candidate.scores.some(({ status }) => status !== "pending");
                    return (
                      <li key={`${candidate.campaignId}-${candidate.id}`} className="grid grid-cols-[2.25rem_3.75rem_minmax(0,1fr)] gap-x-3 gap-y-4 py-6 sm:grid-cols-[2.25rem_3.75rem_minmax(0,1fr)_auto]">
                        {checkbox(candidate)}
                        <OverallScore className="pt-1.5" value={candidate.overallScore} />
                        <div className="min-w-0">
                          <h2 className="break-words text-[1.125rem] font-semibold leading-snug">{candidate.name}</h2>
                          <CandidateFlag scores={candidate.scores} />
                          <p className="break-words text-[0.9375rem] text-muted-foreground">
                            {[
                              stage === "everyone" ? STAGE_NAME[candidate.stage] : null,
                              campaignOptions.length > 1 && campaign === "all" ? candidate.campaignName : null,
                              candidate.sessionName,
                            ].filter(Boolean).join(" · ")}
                          </p>
                          {candidate.stage === "doing" ? <p className="text-[0.9375rem] text-muted-foreground">{describeScores(candidate.scores)}</p> : null}
                        </div>
                        <BriefRowLink className="col-start-3 -mt-3 sm:col-start-4 sm:row-start-1 sm:mt-0 sm:self-start" href={candidateReportHref(candidate)} about={candidate.name}>
                          {candidate.stage === "doing" || candidate.stage === "not_started" ? "See progress" : "Read report"}
                        </BriefRowLink>
                        <div className="col-span-full space-y-5 empty:hidden sm:col-span-2 sm:col-start-3">
                          {marked ? <CandidateScoreBars scores={candidate.scores} /> : null}
                          <Journey candidate={candidate} interviewsOn={interviewsOn} onEmail={() => setEmailing([candidate.id])} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </BriefCard>
            )}
          </>
        )}
        <BriefUpdated at={lastRefreshAt} loading={loading} onRefresh={() => void loadOverview(true)} />
      </div>

      {emailing ? (
        <RejectionEmailPanel candidates={notTold} initialIds={emailing} onClose={() => setEmailing(null)} onSent={() => void loadOverview(true)} />
      ) : null}

      {comparing.length ? (
        <div role="region" aria-label="Compare candidates" className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            <p className="font-semibold">
              {comparing.length} selected<span className="font-normal text-muted-foreground"> · up to {MAX_COMPARE} from one campaign</span>
            </p>
            <p id="hm-compare-reason" aria-live="polite" className="text-[0.9375rem] text-muted-foreground">{compareBlocker ?? "Ready to compare."}</p>
          </div>
          <div className="flex shrink-0 gap-3">
            <Button variant="outline" onClick={() => setComparing([])}>Clear</Button>
            <Button
              disabled={compareBlocker !== null}
              aria-describedby="hm-compare-reason"
              onClick={() => router.push(compareHref(comparing.map(({ candidateSessionId }) => candidateSessionId)))}
            >
              <Columns3 className="h-4 w-4" aria-hidden="true" />
              Compare
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function CandidateTable({ rows, checkbox }: { rows: CandidateRow[]; checkbox: (candidate: CandidateRow) => React.ReactNode }) {
  // Campaigns can use different assessments, so take every name there is.
  const names = [...new Set(rows.flatMap(({ scores }) => scores.map(({ name }) => name)))];
  return (
    <BriefCard className="py-2 sm:py-4">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Candidates table">
        <table className={briefTable.table}>
          <thead>
            <tr>
              <th scope="col" className={briefTable.head}><span className="sr-only">Compare</span></th>
              {["Candidate", "Overall", ...names].map((heading) => <th key={heading} scope="col" className={briefTable.head}>{heading}</th>)}
              <th scope="col" className={briefTable.head}><span className="sr-only">Report</span></th>
            </tr>
          </thead>
          <tbody className="[&>tr:last-child>*]:border-0">
            {rows.map((candidate) => (
              <tr key={`${candidate.campaignId}-${candidate.id}`}>
                <td className={briefTable.cell}>{checkbox(candidate)}</td>
                <th scope="row" className={cn(briefTable.cell, "min-w-[11rem] font-semibold")}>
                  {candidate.name}
                  <span className="block text-[0.9375rem] font-normal"><CandidateFlag scores={candidate.scores} /></span>
                </th>
                <td className={cn(briefTable.cell, "text-[1.1875rem] font-semibold tabular-nums")}>{candidate.overallScore ?? "–"}</td>
                {names.map((name) => {
                  const item = candidate.scores.find((score) => score.name === name);
                  return (
                    <td key={name} className={cn(briefTable.cell, "tabular-nums", item?.metStandard === false && "font-semibold text-destructive", item?.score == null && "text-muted-foreground")}>
                      {item ? scoreText(item) : "Not given"}
                      {item?.metStandard === false ? <span className="sr-only">, below the standard</span> : null}
                    </td>
                  );
                })}
                <td className={briefTable.cell}><BriefRowLink href={candidateReportHref(candidate)} about={candidate.name}>Report</BriefRowLink></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </BriefCard>
  );
}

function Filter({ label, all, value, onChange, options }: { label: string; all: string; value: string; onChange: (value: string) => void; options: { label: string; value: string }[] }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[1rem] font-semibold">{label}</label>
      <Select value={options.some((option) => option.value === value) ? value : "all"} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-12 rounded-[0.625rem] bg-card"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{all}</SelectItem>
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
