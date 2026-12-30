"use client";

import { useMemo, useState } from "react";
import { Plus, UserRound, UserRoundPlus, Users } from "lucide-react";
import { type Found, matching, SearchDialog, SearchResults, SHOWN } from "@/components/dashboard/brief/portal-search";
import { useClientPortal } from "@/context/client-portal-provider";
import { useClientWaiting } from "@/hooks/use-client-waiting";
import { clientNav } from "@/lib/client-nav";
import { currentStep, personHref, timeAtStep } from "@/lib/client/final-candidates";
import { ownerTitle } from "@/lib/client/areas";
import { type TeamMember, teamMembers } from "@/lib/client/team";
import { HIRING_STEP_LABELS } from "@/lib/hiring-steps";
import type { ClientSharedCandidate } from "@/types/client-portal";

const words = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" ").toLowerCase();

/** Finds a candidate, someone on the team or a page. Only looks through what this person can open. */
export function ClientSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { can } = useClientPortal();
  const kinds = [...(can("final_candidates") ? ["candidate"] : []), ...(can("team") ? ["person on your team"] : []), "page"];
  const about = `Find a ${new Intl.ListFormat("en-GB", { type: "disjunction" }).format(kinds)}`;
  return (
    <SearchDialog about={`${about}.`} open={open} onOpenChange={onOpenChange}>
      <Results placeholder={about} onDone={() => onOpenChange(false)} />
    </SearchDialog>
  );
}

function Results({ placeholder, onDone }: { placeholder: string; onDone: () => void }) {
  const [typed, setTyped] = useState("");
  const { access, activeHiringManagers, assessors, can, entitlements, portalUsers, seatSlots, sharedError, sharedLoaded } = useClientPortal();
  const { candidates, toPickUp } = useClientWaiting();
  const seesTeam = can("team");
  const canAdd = can("billing") && entitlements?.canRequestUpgrades !== false;

  const all = useMemo(() => {
    const candidate = (person: ClientSharedCandidate): Found => {
      const step = HIRING_STEP_LABELS[currentStep(person)];
      return {
        id: `candidate-${person.documentId}`,
        label: person.candidateName,
        more: `${step} · ${person.role}`,
        href: personHref(person),
        icon: UserRound,
        words: words(person.candidateName, person.candidateEmail, person.campaignName, person.role, step),
      };
    };
    const member = ({ assessor, email, id, manager, name, seatInvite, user }: TeamMember): Found => {
      const roles = [manager || seatInvite ? "Assessment team" : null, user ? (user.isOwner ? ownerTitle(user) : "Account team") : null, assessor ? "Assessor" : null].filter(Boolean).join(", ");
      return { id: `team-${id}`, label: name, more: roles, href: `/client-dashboard/team?person=${encodeURIComponent(id)}`, icon: Users, words: words(name, email, roles) };
    };
    const { main, more } = clientNav(access?.areas ?? []);
    return {
      candidates: candidates.map(candidate),
      waiting: toPickUp.slice(0, SHOWN).map((person) => ({ ...candidate(person), more: timeAtStep(person) })),
      team: seesTeam ? teamMembers({ managers: activeHiringManagers, seats: seatSlots, users: portalUsers, assessors }).map(member) : [],
      pages: [
        ...[...main, ...more].map(({ href, icon, label }): Found => ({ id: href, label, href, icon, words: label.toLowerCase() })),
        ...(seesTeam ? [{ id: "invite", label: "Invite someone", href: "/client-dashboard/team?invite=someone", icon: UserRoundPlus, words: "invite add hiring manager account team someone new person" }] : []),
        ...(canAdd ? [{ id: "add", label: "Add to your plan", href: "/client-dashboard/billing/add", icon: Plus, words: "add to your plan seat seats assessment buy upgrade billing" }] : []),
      ],
    };
  }, [access, activeHiringManagers, assessors, canAdd, candidates, portalUsers, seatSlots, seesTeam, toPickUp]);

  const groups = (typed.trim()
    ? [
        { title: "Candidates", items: matching(all.candidates, typed) },
        { title: "Team", items: matching(all.team, typed) },
        { title: "Go to", items: matching(all.pages, typed) },
      ]
    : [
        { title: "Waiting for checks to start", items: all.waiting },
        { title: "Go to", items: all.pages },
      ]
  ).filter(({ items }) => items.length);
  const empty = can("final_candidates") && !sharedLoaded ? (sharedError ? "We couldn't load your candidates. Try again in a minute." : "Loading…") : undefined;

  return <SearchResults typed={typed} onType={setTyped} placeholder={placeholder} groups={groups} empty={empty} onDone={onDone} />;
}
