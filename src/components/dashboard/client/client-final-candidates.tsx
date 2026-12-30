"use client";

import Link from "next/link";
import { type MouseEvent, Suspense, useId, useMemo, useRef, useState } from "react";
import { Check, FolderKanban, Search, X } from "lucide-react";
import { BriefEmpty, BriefFlag, BriefLoading, briefTable } from "@/components/dashboard/brief/brief-ui";
import { PageHeader, PageTabs } from "@/components/dashboard/brief/page-header";
import { ClientErrorBanner } from "@/components/dashboard/client/client-portal-ui";
import { NotProceedingDialog } from "@/components/dashboard/client/client-not-proceeding";
import { StepPill } from "@/components/dashboard/client/portal/client-ui";
import { FinalCandidatePanel, NEXT_STEP } from "@/components/dashboard/client/portal/final-candidate-panel";
import { HiredDialog } from "@/components/dashboard/client/portal/hired-dialog";
import { MessageDialog, type MessageStart } from "@/components/dashboard/client/portal/message-dialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useClientPortal } from "@/context/client-portal-provider";
import { addressOf, usePageAddress } from "@/hooks/use-page-address";
import { currentStep, FINAL_CANDIDATES, passedOnBy, sortFinalCandidates, stepNote, timeAtStep, waitingTooLong } from "@/lib/client/final-candidates";
import { HIRING_STEP_LABELS, HIRING_STEPS, type HiringStep } from "@/lib/hiring-steps";
import type { ClientSharedCandidate } from "@/types/client-portal";
import { cn } from "@/lib/utils";

type Tab = HiringStep | "all";
const TABS: readonly { id: Tab; label: string }[] = [...HIRING_STEPS.map((id) => ({ id, label: HIRING_STEP_LABELS[id] })), { id: "all", label: "All" }];
/** What the time in each tab means. */
const TIME_HEADING: Record<Tab, string> = { passed_on: "Waiting", checks_in_progress: "In checks for", hired: "Hired on", not_proceeding: "Closed on", all: "Where they are" };
/** Hired and closed people build up. Anyone still being worked on is always shown. */
const PAGE = 25;

/** Everyone the hiring managers passed on, for recruitment to check and hire. */
export function ClientFinalCandidates() {
  return (
    <Suspense fallback={<BriefLoading label="Loading candidates…" />}>
      <FinalCandidates />
    </Suspense>
  );
}

type PopUp = { about: ClientSharedCandidate } & ({ kind: "hired" | "stop" } | { kind: "message"; start: MessageStart });

function FinalCandidates() {
  const { sharedCandidates, sharedError, sharedLoaded, setHiringStep } = useClientPortal();
  const { settings, change } = usePageAddress(["step", "person", "campaign", "q"], ["person"]);
  const asked = TABS.find(({ id }) => id === settings.step)?.id ?? null;
  const [popUp, setPopUp] = useState<PopUp | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** Who has just moved out of the list they were in. */
  const [moved, setMoved] = useState<{ id: string; text: string } | null>(null);
  const [showing, setShowing] = useState({ of: "", count: PAGE });
  const searchId = useId();

  const everyone = useMemo(() => sortFinalCandidates(sharedCandidates), [sharedCandidates]);
  const campaigns = useMemo(() => [...new Set(everyone.map(({ campaignName }) => campaignName))].sort((a, b) => a.localeCompare(b)), [everyone]);
  const matching = useMemo(() => {
    const words = settings.q.toLowerCase().split(/\s+/).filter(Boolean);
    return everyone.filter(({ candidateName, candidateEmail, role, campaignName }) => {
      const about = `${candidateName} ${candidateEmail} ${role} ${campaignName}`.toLowerCase();
      return (!settings.campaign || campaignName === settings.campaign) && words.every((word) => about.includes(word));
    });
  }, [everyone, settings.campaign, settings.q]);
  const at = (step: HiringStep, people = matching) => people.filter((candidate) => currentStep(candidate) === step);

  // Opens on whoever needs them. Decided once, so finishing the last person doesn't change the list under them.
  const opened = useRef<Tab | null>(null);
  if (asked) opened.current = null;
  else if (sharedLoaded && !opened.current) {
    const person = everyone.find(({ documentId }) => documentId === settings.person);
    opened.current = person ? currentStep(person) : at("passed_on", everyone).length || !everyone.length ? "passed_on" : at("checks_in_progress", everyone).length ? "checks_in_progress" : "all";
  }
  const tab: Tab = asked ?? opened.current ?? "passed_on";
  const inTab = tab === "all" ? matching : at(tab);
  const narrowed = Boolean(settings.q.trim() || settings.campaign);
  const list = `${tab} ${settings.q} ${settings.campaign}`;
  const limit = tab === "passed_on" || tab === "checks_in_progress" ? Infinity : showing.of === list ? showing.count : PAGE;
  const shown = inTab.slice(0, limit);

  // The arrows keep going through the list as it was when they opened someone, wherever people have moved since.
  const order = useRef<string[]>([]);
  if (!settings.person) order.current = [];
  else if (sharedLoaded && !order.current.includes(settings.person)) {
    const ids = inTab.map(({ documentId }) => documentId);
    order.current = ids.includes(settings.person) ? ids : [settings.person];
  }
  const inPanel = order.current.flatMap((id) => sharedCandidates.find(({ documentId }) => documentId === id) ?? []);
  const panelOpen = inPanel.some(({ documentId }) => documentId === settings.person);

  const step = async (candidate: ClientSharedCandidate, to: HiringStep) => {
    setProblem(null);
    setMoved(null);
    if (to === "hired") return setPopUp({ kind: "hired", about: candidate });
    setSaving(candidate.documentId);
    try {
      await setHiringStep(candidate, to);
      // In the panel they can see it change.
      if (!panelOpen) setMoved({ id: candidate.documentId, text: `Checks started for ${candidate.candidateName}.` });
    } catch (failed) {
      setProblem(`${candidate.candidateName}: ${(failed as Error).message}`);
    } finally {
      setSaving(null);
    }
  };
  const message = (candidate: ClientSharedCandidate) => {
    const now = currentStep(candidate);
    setPopUp({ kind: "message", about: candidate, start: now === "hired" ? "blank" : now === "not_proceeding" ? "not_proceeding" : "inperson" });
  };
  const look = (id: string | null) => {
    setProblem(null);
    setMoved(null);
    change({ person: id ?? "" });
  };
  const hrefFor = (candidate: ClientSharedCandidate) => `${FINAL_CANDIDATES}?${addressOf({ ...settings, step: tab, person: candidate.documentId })}`;

  return (
    <>
      <PageHeader title="Final candidates" lead="People your hiring managers passed on to you." />

      {!sharedLoaded && !sharedError ? <BriefLoading label="Loading candidates…" rows={6} /> : (
        <div className="space-y-4">
          {sharedError ? <ClientErrorBanner>{sharedError}</ClientErrorBanner> : null}
          {everyone.length ? (
            <>
              <PageTabs
                label="Show"
                value={tab}
                onChange={(next) => { setMoved(null); change({ step: next }); }}
                choices={TABS.map(({ id, label }) => ({ id, label, count: id === "all" ? matching.length : at(id).length }))}
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-0 flex-1 basis-56 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <label htmlFor={searchId} className="sr-only">Find a candidate</label>
                  <input
                    id={searchId}
                    type="search"
                    autoComplete="off"
                    placeholder="Name, email, role or campaign"
                    value={settings.q}
                    onChange={(event) => change({ q: event.target.value })}
                    className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-[0.9375rem] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                {campaigns.length > 1 || settings.campaign ? <CampaignButton campaigns={campaigns} value={settings.campaign} onChange={(campaign) => change({ campaign })} /> : null}
                {narrowed ? <p role="status" className="ml-auto text-[0.9375rem] text-muted-foreground">{inTab.length} {inTab.length === 1 ? "match" : "matches"}</p> : null}
              </div>
            </>
          ) : null}

          {problem && !panelOpen ? <ClientErrorBanner>{problem}</ClientErrorBanner> : null}
          <div role="status" className={cn(moved && !panelOpen ? "ctrl-swap flex flex-wrap items-center gap-x-3 rounded-lg bg-success/10 px-4 py-2 text-[0.9375rem]" : "sr-only")}>
            {moved && !panelOpen ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span className="min-w-0 break-words">{moved.text}</span>
                <button type="button" onClick={() => look(moved.id)} className="min-h-10 rounded-md font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Open<span className="sr-only"> their details</span></button>
              </>
            ) : null}
          </div>

          {shown.length ? (
            <PeopleTable
              people={shown}
              tab={tab}
              looking={panelOpen ? settings.person : null}
              saving={saving}
              hrefFor={hrefFor}
              onLook={look}
              onStep={(candidate, to) => void step(candidate, to)}
            />
          ) : everyone.length ? (
            <BriefEmpty
              title={narrowed ? "No matches" : "Nobody is at this step"}
              action={narrowed ? <Button variant="outline" onClick={() => change({ q: "", campaign: "", step: "all" })}>Show everyone</Button> : undefined}
            >
              {narrowed ? "Try part of a name, or another tab." : null}
            </BriefEmpty>
          ) : sharedError ? null : (
            <BriefEmpty title="No candidates yet">When a hiring manager passes someone on, they appear here and you get an email.</BriefEmpty>
          )}
          {inTab.length > shown.length ? (
            <Button variant="outline" className="h-10" onClick={() => setShowing({ of: list, count: limit + PAGE })}>Show {Math.min(PAGE, inTab.length - shown.length)} more</Button>
          ) : null}
        </div>
      )}

      <FinalCandidatePanel
        people={inPanel}
        id={settings.person || null}
        onChange={look}
        onStep={(candidate, to) => void step(candidate, to)}
        onStop={(about) => { setProblem(null); setPopUp({ kind: "stop", about }); }}
        onMessage={message}
        busy={saving !== null}
        error={problem}
        paused={popUp !== null}
      />
      {popUp?.kind === "hired" ? <HiredDialog candidate={popUp.about} onClose={() => setPopUp(null)} onMessage={() => setPopUp({ kind: "message", about: popUp.about, start: "blank" })} /> : null}
      {popUp?.kind === "stop" ? <NotProceedingDialog candidate={popUp.about} onClose={() => setPopUp(null)} /> : null}
      {popUp?.kind === "message" ? <MessageDialog candidate={popUp.about} start={popUp.start} onClose={() => setPopUp(null)} /> : null}
    </>
  );
}

function CampaignButton({ campaigns, value, onChange }: { campaigns: readonly string[]; value: string; onChange: (campaign: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" className="h-10 gap-2 px-3.5">
            <FolderKanban className="h-4 w-4 shrink-0" aria-hidden="true" />
            {value ? <span className="sr-only">Campaign: </span> : null}
            <span className="max-w-[14rem] truncate">{value || "Campaign"}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[19rem] max-w-[calc(100vw-2rem)] p-2">
          <ul aria-label="Campaigns" className="max-h-72 overflow-y-auto">
            {["", ...campaigns].map((campaign) => (
              <li key={campaign}>
                <button
                  type="button"
                  aria-pressed={campaign === value}
                  onClick={() => { onChange(campaign); setOpen(false); }}
                  className={cn("flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[0.9375rem] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", campaign === value && "font-semibold")}
                >
                  <span className="min-w-0 break-words">{campaign || "All campaigns"}</span>
                  {campaign === value ? <Check className="ml-auto h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
      {value ? <button type="button" onClick={() => onChange("")} aria-label="Show all campaigns" className="ml-1 flex h-10 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="h-4 w-4" aria-hidden="true" /></button> : null}
    </div>
  );
}

function PeopleTable({ people, tab, looking, saving, hrefFor, onLook, onStep }: {
  people: readonly ClientSharedCandidate[];
  tab: Tab;
  looking: string | null;
  /** Whose step is being saved. */
  saving: string | null;
  hrefFor: (candidate: ClientSharedCandidate) => string;
  onLook: (id: string) => void;
  onStep: (candidate: ClientSharedCandidate, to: HiringStep) => void;
}) {
  const { cell, head } = briefTable;
  const actions = people.some((candidate) => NEXT_STEP[currentStep(candidate)]);
  const look = (event: MouseEvent, id: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onLook(id);
  };
  return (
    <div className={briefTable.shell} data-quick-look-list>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Candidates table">
        <table role="table" aria-label="Final candidates" className={briefTable.table}>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader" className={head}>Candidate</th>
              <th scope="col" role="columnheader" className={cn(head, "ctrl-list-score")}>Passed on by</th>
              <th scope="col" role="columnheader" className={head}>{TIME_HEADING[tab]}</th>
              {actions ? <th scope="col" role="columnheader" className={head}><span className="sr-only">Next step</span></th> : null}
            </tr>
          </thead>
          <tbody role="rowgroup" className="[&>tr:last-child>*]:border-0">
            {people.map((candidate) => {
              const { documentId: id, candidateName: name } = candidate;
              const step = currentStep(candidate);
              const next = NEXT_STEP[step];
              const note = stepNote(candidate);
              const together = tab === "all" && Boolean(note) && !waitingTooLong(candidate);
              return (
                <tr key={id} role="row" aria-label={name} className={cn("ctrl-list-row relative transition-colors duration-150", looking === id ? "bg-primary/10" : "[@media(hover:hover)]:hover:bg-muted/60")}>
                  <th scope="row" role="rowheader" className={cn(cell, "ctrl-list-name ctrl-list-name-alone !py-4 font-normal")}>
                    <Link
                      prefetch={false}
                      id={`candidate-${id}`}
                      href={hrefFor(candidate)}
                      onClick={(event) => look(event, id)}
                      aria-current={looking === id ? "true" : undefined}
                      className="break-words font-semibold after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                    >
                      {name}
                    </Link>
                    <span className="block break-words text-[0.875rem] text-muted-foreground">{candidate.role}</span>
                  </th>
                  <td role="cell" className={cn(cell, "ctrl-list-score break-words")}>{passedOnBy(candidate) ?? <span className="text-muted-foreground">Not recorded</span>}</td>
                  <td role="cell" className={cn(cell, "ctrl-list-when")}>
                    {tab === "all" ? <span className="mb-1 block"><StepPill step={step} /></span> : null}
                    {waitingTooLong(candidate) ? <BriefFlag tone="warn">{timeAtStep(candidate)}</BriefFlag> : <span className={cn(tab === "all" && "text-[0.875rem] text-muted-foreground")}>{timeAtStep(candidate)}{together ? `, ${note}` : null}</span>}
                    {note && !together ? <span className="block break-words text-[0.875rem] text-muted-foreground">{note}</span> : null}
                  </td>
                  {actions ? (
                    <td role="cell" className={cn(cell, "ctrl-list-next text-right")}>
                      {next ? (
                        <button
                          type="button"
                          disabled={saving !== null}
                          onClick={() => onStep(candidate, next.to)}
                          className="relative z-10 inline-flex min-h-9 items-center whitespace-nowrap rounded-lg border border-[hsl(var(--brief-button-border))] bg-card px-3 text-[0.875rem] font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 [@media(pointer:coarse)]:min-h-11"
                        >
                          {saving === id ? "Saving…" : next.label}<span className="sr-only">, {name}</span>
                        </button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
