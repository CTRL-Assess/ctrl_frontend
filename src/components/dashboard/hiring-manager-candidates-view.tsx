"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { Columns3, ListFilter, Mail, Search, X } from "lucide-react";
import { PageHeader, PageTabs } from "@/components/dashboard/brief/page-header";
import { BriefCallout, BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { CandidateTable, sortCandidates, sortFromText, sortToText } from "@/components/dashboard/brief/candidate-table";
import { SavedFilters } from "@/components/dashboard/brief/saved-filters";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import { assessmentDay } from "@/lib/candidate/application-name";
import { RejectionEmailPanel, type RejectedCandidate } from "@/components/dashboard/hiring-manager-rejection-emails";
import { NoRecruitmentNotice } from "@/components/dashboard/no-recruitment-notice";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { HIRING_STEP_LABELS, HIRING_STEPS } from "@/lib/hiring-steps";
import { compareHref, compareSelectionBlocker, MAX_COMPARE } from "@/lib/hiring-manager/candidate-comparison";
import { buildCandidateRows, CHECKS, hasCheck, notToldYet, type Check, type CandidateRow, type CandidateStage } from "@/lib/hiring-manager/candidate-rows";
import { INTERVIEW_STAGES, interviewStage } from "@/lib/interviews/progress";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";

type Stage = CandidateStage | "everyone";
const STAGES: readonly { id: Stage; label: string }[] = [
  { id: "everyone", label: "Everyone" },
  { id: "decide", label: "To decide" },
  { id: "interview", label: "Interviews" },
  { id: "passed", label: "Passed on" },
  { id: "rejected", label: "Rejected" },
  { id: "doing", label: "In progress" },
  { id: "not_started", label: "Not started" },
];
const SORTS = [
  { value: "finished", label: "First to finish" },
  { value: "-finished", label: "Last to finish" },
  { value: "score", label: "Highest overall score" },
  { value: "-score", label: "Lowest overall score" },
  { value: "name", label: "Name, A to Z" },
  { value: "-name", label: "Name, Z to A" },
];
/** Everything that narrows the list. Empty means it isn't used. */
const NO_FILTERS = { q: "", campaign: "", session: "", interview: "", outcome: "", check: "" };
type Filters = typeof NO_FILTERS;

export function HiringManagerCandidatesView() {
  return (
    <Suspense fallback={<BriefLoading label="Loading candidates…" />}>
      <Candidates />
    </Suspense>
  );
}

const settingsFrom = (asked: Pick<URLSearchParams, "get">) => ({
  stage: STAGES.find(({ id }) => id === asked.get("stage"))?.id ?? null,
  sort: sortFromText(asked.get("sort")),
  filters: Object.fromEntries(Object.keys(NO_FILTERS).map((key) => [key, asked.get(key) ?? ""])) as Filters,
});

function toQuery({ stage, sort, filters }: ReturnType<typeof settingsFrom>) {
  const query = new URLSearchParams();
  if (stage) query.set("stage", stage);
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  const by = sortToText(sort);
  if (by !== "finished") query.set("sort", by);
  return query.toString();
}

/** What the list shows. It's kept in the address, so going back from a report returns to the same list. */
function useListSettings() {
  const asked = useSearchParams().toString();
  const [settings, setSettings] = useState(() => settingsFrom(new URLSearchParams(asked)));
  const written = useRef(asked);
  // A link to this page, such as one in the left column, asks for another list.
  // What they've just typed can arrive here late, so go by the address itself.
  useEffect(() => {
    const address = new URLSearchParams(window.location.search).toString();
    if (asked !== address || asked === written.current) return;
    written.current = asked;
    setSettings(settingsFrom(new URLSearchParams(asked)));
  }, [asked]);
  const change = (next: Partial<typeof settings>) => {
    const all = { ...settings, ...next };
    setSettings(all);
    written.current = toQuery(all);
    const address = new URL(window.location.href);
    address.search = written.current;
    window.history.replaceState(null, "", address);
  };
  const open = (query: string) => change(settingsFrom(new URLSearchParams(query)));
  return { settings, change, query: toQuery(settings), open };
}

function Candidates() {
  const { campaignDetails: campaigns, error, hasRecruitment, interviewsOn, lastRefreshAt, loadOverview, rejectionEmailsOn } = useHiringManagerPortal();
  const { settings: { stage: chosenStage, sort, filters: asked }, change, query, open: openSaved } = useListSettings();
  // An old link or saved filter can still ask who hasn't been told.
  const filters = useMemo(() => (!rejectionEmailsOn && asked.outcome === "not_told" ? { ...asked, outcome: "" } : asked), [asked, rejectionEmailsOn]);
  const router = useRouter();
  const searchId = useId();
  /** Who is ticked when the email panel opens. Null while it's closed. */
  const [emailing, setEmailing] = useState<string[] | null>(null);
  // Kept across filter changes, so people from several searches can be ticked.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  const candidates = useMemo(() => buildCandidateRows(campaigns), [campaigns]);
  const campaignOptions = useMemo(
    () => [...new Map(candidates.map(({ campaignId, campaignName }) => [campaignId, campaignName]))].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
    [candidates],
  );
  const sessionOptions = useMemo(
    () => [...new Set(candidates.filter(({ campaignId }) => !filters.campaign || campaignId === filters.campaign).map(({ sessionName }) => sessionName))].sort().map((value) => ({ value, label: value })),
    [candidates, filters.campaign],
  );
  const interviewOptions = Object.entries(INTERVIEW_STAGES).map(([value, label]) => ({ value, label }));
  const outcomeOptions = [...(rejectionEmailsOn ? [{ value: "not_told", label: "Rejected, not told yet" }] : []), ...HIRING_STEPS.map((step) => ({ value: step as string, label: HIRING_STEP_LABELS[step] }))];

  const checkOptions = Object.entries(CHECKS).map(([value, label]) => ({ value, label }));

  const matching = useMemo(() => {
    const { campaign, check, interview, outcome, session } = filters;
    const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
    return candidates.filter((candidate) => {
      const about = `${candidate.name} ${candidate.email ?? ""}`.toLowerCase();
      return (!campaign || candidate.campaignId === campaign) &&
        (!session || candidate.sessionName === session) &&
        (!outcome || (outcome === "not_told" ? notToldYet(candidate) : candidate.hiring?.step === outcome)) &&
        (!(check in CHECKS) || hasCheck(candidate.scores, check as Check)) &&
        (!interview || interviewStage(candidate.interview) === interview) &&
        words.every((word) => about.includes(word));
    });
  }, [candidates, filters]);

  // Opens on the people who need them, if there are any.
  const stage: Stage = chosenStage ?? (candidates.some((candidate) => candidate.stage === "decide") ? "decide" : "everyone");
  const shown = useMemo(
    () => sortCandidates(matching.filter((candidate) => stage === "everyone" || candidate.stage === stage), sort),
    [matching, sort, stage],
  );
  const notTold: RejectedCandidate[] = useMemo(
    () => (rejectionEmailsOn ? candidates.filter(notToldYet) : []).map(({ id, name, campaignName, role, startsAt }) => ({ id, name, campaign: campaignName, role, date: assessmentDay(startsAt) ?? "" })),
    [candidates, rejectionEmailsOn],
  );

  const setFilter = (next: Partial<Filters>, to: { stage?: Stage } = {}) => change({ ...to, filters: { ...filters, ...next } });
  const clearFilters = () => change({ filters: NO_FILTERS });
  const pick = (rows: readonly CandidateRow[], on: boolean) =>
    setPicked((current) => {
      const next = new Set(current);
      for (const { id } of rows) if (on) next.add(id); else next.delete(id);
      return next;
    });

  const firstLoad = lastRefreshAt === null && candidates.length === 0 && !error;
  /** Nothing has loaded, so don't say there's nobody. */
  const failed = Boolean(error) && candidates.length === 0;
  const chips = ([
    ["check", "To check", checkOptions],
    ["session", "Session", sessionOptions],
    ["interview", "Interview", interviewOptions],
    ["outcome", "Outcome", outcomeOptions],
  ] as const).flatMap(([key, label, options]) => (filters[key] ? [{ key, label, value: options.find(({ value }) => value === filters[key])?.label ?? filters[key] }] : []));
  const filtered = Object.values(filters).some(Boolean);

  const chosen = candidates.filter(({ id }) => picked.has(id));
  const blocker = compareSelectionBlocker(chosen.map(({ id, campaignId }) => ({ candidateSessionId: id, campaignId })));
  const toEmail = rejectionEmailsOn ? chosen.filter(notToldYet) : [];
  const nameOf = (count: number) => (count === 1 ? "candidate" : "candidates");

  return (
    <>
      <PageHeader title="Candidates" lead="Scores are out of 100 and aren't a recommendation to hire." />

      {firstLoad ? <BriefLoading label="Loading candidates…" rows={6} /> : (
        <div className="space-y-4">
          <PageTabs
            label="Show"
            value={stage}
            onChange={(next) => change({ stage: next })}
            choices={STAGES
              // An empty group is one more thing to read past.
              .filter(({ id }) => id === stage || id === "everyone" || id === "decide" || candidates.some((candidate) => candidate.stage === id))
              .map(({ id, label }) => ({ id, label, count: failed ? undefined : id === "everyone" ? matching.length : matching.filter((candidate) => candidate.stage === id).length }))}
          />
          {error ? <HmErrorBanner>{error}</HmErrorBanner> : null}
          {hasRecruitment === false && candidates.some(({ hiring }) => hiring) ? <NoRecruitmentNotice /> : null}

          {candidates.length ? (
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-0 flex-1 basis-56 sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <label htmlFor={searchId} className="sr-only">Find a name</label>
                  <input
                    id={searchId}
                    type="search"
                    autoComplete="off"
                    placeholder="Name or email"
                    value={filters.q}
                    onChange={(event) => setFilter({ q: event.target.value })}
                    className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-[0.9375rem] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                {campaignOptions.length > 1 || filters.campaign ? (
                  <Choose label="Campaign" hideLabel all="All campaigns" className="w-auto min-w-[11rem] max-w-[18rem]" value={filters.campaign} options={campaignOptions} onChange={(campaign) => setFilter({ campaign, session: "" })} />
                ) : null}
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="h-10 gap-2 px-3.5">
                      <ListFilter className="h-4 w-4" aria-hidden="true" />Filter and sort
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[19rem] max-w-[calc(100vw-2rem)] space-y-4">
                    <Choose label="To check" all="Everyone" value={filters.check} options={checkOptions} onChange={(check) => setFilter({ check })} />
                    <Choose label="Session" all="Any session" value={filters.session} options={sessionOptions} onChange={(session) => setFilter({ session })} />
                    {interviewsOn ? <Choose label="Interview" all="Any" value={filters.interview} options={interviewOptions} onChange={(interview) => setFilter({ interview })} /> : null}
                    <Choose label="Outcome" all="Any outcome" value={filters.outcome} options={outcomeOptions} onChange={(outcome) => setFilter({ outcome }, outcome ? { stage: "everyone" } : {})} />
                    <Choose label="Sort by" value={sortToText(sort)} options={SORTS} onChange={(value) => change({ sort: sortFromText(value) })} />
                  </PopoverContent>
                </Popover>
                <SavedFilters query={query} onOpen={openSaved} />
                <p className="ml-auto text-[0.9375rem] text-muted-foreground" role="status">{failed ? null : `${shown.length} ${nameOf(shown.length)}`}</p>
              </div>
              {filtered ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {chips.map(({ key, label, value }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter({ [key]: "" })}
                      aria-label={`Remove filter: ${label}, ${value}`}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-card pl-3 pr-2 text-[0.875rem] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11"
                    >
                      <span className="text-muted-foreground">{label}</span> <span className="font-semibold">{value}</span>
                      <X className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    </button>
                  ))}
                  <button type="button" onClick={clearFilters} className="min-h-8 rounded-md px-1 text-[0.875rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11">Clear filters</button>
                </div>
              ) : null}
            </div>
          ) : null}

          {notTold.length && (stage === "rejected" || stage === "everyone") ? (
            <BriefCallout
              title={`${notTold.length} rejected ${notTold.length === 1 ? "candidate hasn't" : "candidates haven't"} been told yet`}
              action={
                <Button className="h-10" onClick={() => setEmailing(notTold.length === 1 ? [notTold[0]!.id] : [])}>
                  {notTold.length === 1 ? "Email candidate" : "Choose who to email"}
                </Button>
              }
            >
              They won&apos;t know until you email them.
            </BriefCallout>
          ) : null}

          {shown.length ? (
            <CandidateTable
              rows={shown}
              interviewsOn={interviewsOn}
              rejectionEmailsOn={rejectionEmailsOn}
              showCampaign={!filters.campaign}
              sort={sort}
              onSort={(next) => change({ sort: next })}
              selected={picked}
              onSelect={pick}
              onEmail={rejectionEmailsOn ? ({ id }) => setEmailing([id]) : undefined}
              onRetry={rejectionEmailsOn ? async ({ id }) => {
                await HiringManagerPortalClientService.retryRejectionEmail(id);
                await loadOverview(true);
              } : undefined}
            />
          ) : failed ? null : candidates.length === 0 ? (
            <BriefEmpty title="No candidates yet">People appear here when they join a session.</BriefEmpty>
          ) : (
            <BriefEmpty
              title={filtered ? "No matches" : "Nobody here now"}
              action={<Button variant="outline" onClick={() => change({ stage: "everyone", filters: NO_FILTERS })}>Show everyone</Button>}
            >
              {filtered ? "Clear the filters to see everyone." : "Try another group."}
            </BriefEmpty>
          )}
        </div>
      )}

      {emailing && rejectionEmailsOn ? (
        <RejectionEmailPanel candidates={notTold} initialIds={emailing} onClose={() => setEmailing(null)} onSent={() => void loadOverview(true)} />
      ) : null}

      {chosen.length ? (
        <div role="region" aria-label="Selected candidates" className="ctrl-rise sticky bottom-4 z-20 mx-auto mt-4 flex w-full max-w-[44rem] flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-border bg-popover px-4 py-3 text-popover-foreground shadow-lg">
          <div className="min-w-0">
            <p className="font-semibold tabular-nums">{chosen.length} selected</p>
            <p id="hm-compare-reason" aria-live="polite" className="text-[0.875rem] text-muted-foreground">{blocker ?? `You can compare up to ${MAX_COMPARE}.`}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="ghost" className="h-10" onClick={() => setPicked(new Set())}>Clear</Button>
            {toEmail.length ? (
              <Button variant="outline" className="h-10 gap-2" onClick={() => setEmailing(toEmail.map(({ id }) => id))}>
                <Mail className="h-4 w-4" aria-hidden="true" />Email {toEmail.length} rejected
              </Button>
            ) : null}
            <Button className="h-10 gap-2" disabled={blocker !== null} aria-describedby="hm-compare-reason" onClick={() => router.push(compareHref(chosen.map(({ id }) => id)))}>
              <Columns3 className="h-4 w-4" aria-hidden="true" />Compare
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** A list to choose one from. An empty value means all of them. */
function Choose({ label, hideLabel = false, all, value, onChange, options, className }: {
  label: string;
  hideLabel?: boolean;
  all?: string;
  value: string;
  onChange: (value: string) => void;
  options: { label: string; value: string }[];
  className?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block text-[0.9375rem] font-semibold"}>{label}</label>
      <Select value={options.some((option) => option.value === value) ? value : "all"} onValueChange={(next) => onChange(next === "all" ? "" : next)}>
        <SelectTrigger id={id} className={`h-10 gap-2 rounded-lg bg-card text-[0.9375rem] [&>span]:truncate ${className ?? ""}`}><SelectValue /></SelectTrigger>
        <SelectContent>
          {all ? <SelectItem value="all">{all}</SelectItem> : null}
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
