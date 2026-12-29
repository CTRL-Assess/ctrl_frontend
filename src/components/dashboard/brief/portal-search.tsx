"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarClock, FolderKanban, Plus, UserRound } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { HM_NAV_ITEMS } from "@/lib/hm-nav";
import { buildCandidateRows, candidateReportHref, STAGE_NAME } from "@/lib/hiring-manager/candidate-rows";
import { getHmSessionDisplayName, getHmSessionStatus } from "@/lib/hiring-manager/session-display";

const CAMPAIGNS = "/hiring-manager-dashboard/campaigns";
/** Of each kind. Typing more narrows it down. */
const SHOWN = 6;

type Found = { id: string; label: string; more?: string; href: string; icon: typeof UserRound; words: string };

/** Every word they typed is somewhere in it, and names that start with it come first. */
function matching(items: Found[], typed: string) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  const starts = (item: Found) => (item.label.toLowerCase().startsWith(words[0]!) ? 0 : 1);
  return items.filter((item) => words.every((word) => item.words.includes(word))).sort((a, b) => starts(a) - starts(b)).slice(0, SHOWN);
}

/** Jumps to any candidate, campaign, session or page. */
export function PortalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12vh] max-w-[38rem] translate-y-0 gap-0 overflow-hidden rounded-xl p-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-top-0 max-sm:top-3 max-sm:w-[calc(100%-1.5rem)] sm:rounded-xl [&>button]:hidden">
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Find a candidate, campaign, session or page.</DialogDescription>
        {open ? <Results onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Results({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const { campaigns, campaignDetails, loading, error } = useHiringManagerPortal();

  const all = useMemo(() => {
    const words = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" ").toLowerCase();
    const rows = buildCandidateRows(campaignDetails);
    const candidate = (row: (typeof rows)[number]): Found => ({
      id: `candidate-${row.id}`,
      label: row.name,
      more: `${STAGE_NAME[row.stage]} · ${row.campaignName}`,
      href: candidateReportHref(row),
      icon: UserRound,
      words: words(row.name, row.email, row.campaignName, STAGE_NAME[row.stage]),
    });
    return {
      candidates: rows.map(candidate),
      waiting: rows.filter(({ stage }) => stage === "decide").sort((a, b) => (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~")).slice(0, SHOWN).map((row) => ({ ...candidate(row), more: row.campaignName })),
      campaigns: campaigns.filter(({ status }) => status !== "Archived").map((campaign): Found => ({
        id: `campaign-${campaign.id}`,
        label: campaign.name,
        more: `${campaign.status} · ${campaign.role}`,
        href: `${CAMPAIGNS}/${campaign.id}`,
        icon: FolderKanban,
        words: words(campaign.name, campaign.role, campaign.status, "campaign"),
      })),
      sessions: campaignDetails.flatMap((campaign) => campaign.assessmentSessions.map((session): Found => {
        const name = getHmSessionDisplayName(session);
        return {
          id: `session-${session.id}`,
          label: name,
          more: `${getHmSessionStatus(session)} · ${session.date} · ${campaign.name}`,
          href: `${CAMPAIGNS}/${campaign.id}/sessions/${session.id}`,
          icon: CalendarClock,
          words: words(name, getHmSessionStatus(session), session.location, campaign.name, "session"),
        };
      })),
      pages: [
        { id: "create", label: "Create campaign", href: `${CAMPAIGNS}/create`, icon: Plus, words: "create new add campaign" },
        ...HM_NAV_ITEMS.map((item): Found => ({ id: item.href, label: item.label, href: item.href, icon: item.icon, words: item.label.toLowerCase() })),
      ] as Found[],
    };
  }, [campaignDetails, campaigns]);

  const searching = typed.trim() !== "";
  const groups = (searching
    ? [
        { title: "Candidates", items: matching(all.candidates, typed) },
        { title: "Campaigns", items: matching(all.campaigns, typed) },
        { title: "Sessions", items: matching(all.sessions, typed) },
        { title: "Go to", items: matching(all.pages, typed) },
      ]
    : [
        { title: "Waiting for your decision", items: all.waiting },
        { title: "Go to", items: all.pages },
      ]
  ).filter(({ items }) => items.length);

  return (
    <Command shouldFilter={false} loop className="[&_[cmdk-input-wrapper]]:px-4">
      <CommandInput value={typed} onValueChange={setTyped} placeholder="Find a candidate, campaign or session" className="h-14 text-[1.0625rem]" />
      <CommandList className="max-h-[min(26rem,65vh)] p-1.5">
        <CommandEmpty className="px-4 py-8 text-center text-muted-foreground">
          {loading && !all.campaigns.length ? "Loading…" : error && !all.campaigns.length ? "We couldn't load your candidates and campaigns. Try again in a minute." : `Nothing matches "${typed.trim()}". Try part of a name or email address.`}
        </CommandEmpty>
        {groups.map(({ title, items }) => (
          <CommandGroup key={title} heading={title}>
            {items.map(({ id, label, more, href, icon: Icon }) => (
              <CommandItem
                key={id}
                value={id}
                onSelect={() => {
                  onDone();
                  router.push(href);
                }}
                className="min-h-11 cursor-pointer gap-3 rounded-lg px-3"
              >
                <Icon className="text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 truncate font-medium">{label}</span>
                {more ? <span className="ml-auto min-w-0 max-w-[60%] truncate text-[0.875rem] text-muted-foreground">{more}</span> : null}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}
