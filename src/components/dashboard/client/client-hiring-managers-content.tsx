"use client";

import { Suspense, useState } from "react";
import { Check } from "lucide-react";
import { BriefEmpty, BriefFlag, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, PageHeader, PageTabs } from "@/components/dashboard/brief/page-header";
import { accessText } from "@/components/dashboard/client/client-portal-users";
import { InvitePanel } from "@/components/dashboard/client/portal/invite-panel";
import { campaignCount, LeftPanel, MemberPanel } from "@/components/dashboard/client/portal/member-panel";
import { InvitedPill, type RoleLine, RoleLines, TeamTable } from "@/components/dashboard/client/portal/team-table";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { useClientPortal } from "@/context/client-portal-provider";
import { addressOf, usePageAddress } from "@/hooks/use-page-address";
import { ownerTitle } from "@/lib/client/areas";
import { type EmptySeat, openSeats, seatKey, type TeamMember, teamMembers } from "@/lib/client/team";
import { cn } from "@/lib/utils";
import type { ClientHiringManagerSeat } from "@/types/client-portal";

const TEAM = "/client-dashboard/team";
type Tab = "everyone" | "hiring-managers" | "account-team" | "assessors";
const INVITE = "team-invite";

const ABOUT: Record<Tab, string | null> = {
  everyone: null,
  "hiring-managers": "Hiring managers, who run campaigns in their own portal and pass people on. Each one takes a seat.",
  "account-team": "They use this portal to look after final candidates, the team or billing.",
  assessors: "They interview candidates. Hiring managers choose which campaigns, and they don't take a seat.",
};

/** The Team page: everyone once, with everything they do. */
export function ClientHiringManagersContent() {
  return (
    <Suspense fallback={<BriefLoading label="Loading your team…" rows={5} />}>
      <Team />
    </Suspense>
  );
}

function rolesOf({ assessor, invited, manager, seatInvite, user }: TeamMember): RoleLine[] {
  // It says so by their name if they haven't joined at all.
  const waiting = (yes: boolean) => (yes && !invited ? "Invited. " : "");
  return [
    ...(manager ? [{ role: "Assessment team", about: `${manager.seatLabel ?? "No seat"}. ${campaignCount(manager.openCampaigns)}` }] : []),
    ...(seatInvite ? [{ role: "Assessment team", about: `${waiting(true)}${seatInvite.label}` }] : []),
    ...(user ? [{ role: user.isOwner ? ownerTitle(user) : "Account team", about: `${waiting(user.invited)}${accessText(user)}` }] : []),
    ...(assessor ? [{ role: "Assessor", about: waiting(assessor.invited) || undefined }] : []),
  ];
}

function Team() {
  const { access, activeHiringManagers, assessors, canHaveAssessors, error, loading, portalUsers, previousHiringManagers, seatSlots, summary } = useClientPortal();
  // `invite` is a role, or the seat to invite them to. With `person`, it's for someone who's here already.
  const { settings, change } = usePageAddress(["tab", "person", "invite"], ["person", "invite"]);
  const [said, setSaid] = useState<string | null>(null);

  const members = teamMembers({ managers: activeHiringManagers, seats: seatSlots, users: portalUsers, assessors });
  const inTab: Record<Tab, TeamMember[]> = {
    everyone: members,
    "hiring-managers": members.filter(({ manager, seatInvite }) => manager || seatInvite),
    "account-team": members.filter(({ user }) => user),
    assessors: members.filter(({ assessor }) => assessor),
  };
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "everyone", label: "Everyone", count: members.length },
    { id: "hiring-managers", label: "Assessment team", count: inTab["hiring-managers"].length },
    { id: "account-team", label: "Account team", count: inTab["account-team"].length },
    // Only clients with interviews have them.
    ...(canHaveAssessors || assessors.length ? [{ id: "assessors" as const, label: "Assessors", count: inTab.assessors.length }] : []),
  ];
  const tab = tabs.find(({ id }) => id === settings.tab)?.id ?? "everyone";

  const { free, pending } = openSeats(seatSlots);
  const leftBehind = (seat: EmptySeat) => previousHiringManagers.find(({ openCampaigns, seatNumber }) => openCampaigns > 0 && seatNumber === seat.seatNumber);
  const othersThan = (id?: string) => activeHiringManagers.filter(({ documentId, seatId }) => documentId !== id && seatId);

  const look = (id: string) => { setSaid(null); change({ tab, person: id, invite: "" }); };
  const invite = (what: string, person = "") => { setSaid(null); change({ tab, person, invite: what }); };
  const close = () => change({ person: "", invite: "" });
  const table = {
    looking: settings.person,
    hrefFor: (id: string) => `${TEAM}?${addressOf({ tab, person: id, invite: "" })}`,
    onLook: look,
  };

  const member = members.find(({ ids }) => ids.includes(settings.person));
  const left = previousHiringManagers.find(({ documentId }) => documentId === settings.person);
  const oldSeat = left && free.find((seat) => leftBehind(seat) === left);
  const panel = { returnTo: `team-${member?.id ?? settings.person}`, onClose: close, onDone: (what: string) => { setSaid(what); close(); } };

  return (
    <>
      <PageHeader title="Team" lead="Everyone at your organisation who uses CTRL.">
        {summary ? <button type="button" id={INVITE} className={headerMainClass} onClick={() => invite(tab === "everyone" ? "someone" : tab.replace(/s$/, ""))}>Invite someone</button> : null}
      </PageHeader>

      <div className="space-y-4">
        {error ? <PortalAlert><p>{error}</p></PortalAlert> : null}
        {!summary ? (loading ? <BriefLoading label="Loading your team…" rows={5} /> : error ? null : (
          <BriefEmpty title="Your account isn't open yet">Overview says what needs doing first.</BriefEmpty>
        )) : (
          <>
            <PageTabs label="Show" choices={tabs} value={tab} onChange={(next) => { setSaid(null); change({ tab: next, person: "", invite: "" }); }} />
            <div role="status" className={said ? "ctrl-swap flex items-center gap-3 rounded-lg bg-success/10 px-4 py-3 text-[0.9375rem]" : "sr-only"}>
              {said ? <><Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" /><span className="min-w-0 break-words">{said}</span></> : null}
            </div>
            <div className="space-y-8">
              <div className="space-y-2">
                {ABOUT[tab] ? <p className="text-[0.9375rem] text-muted-foreground">{ABOUT[tab]}</p> : null}
                {seatSlots.length && (tab === "everyone" || tab === "hiring-managers") ? <SeatLine total={seatSlots.length} invited={pending.length} free={free.length} /> : null}
                {inTab[tab].length ? (
                  <TeamTable
                    label="Team"
                    headings={["Name", "What they do"]}
                    {...table}
                    looking={member?.id ?? ""}
                    rows={inTab[tab].map((one) => ({
                      id: one.id,
                      name: one.name,
                      email: one.email === one.name ? undefined : one.email,
                      mark: (
                        <>
                          {one.user && !one.user.invited && one.user.id === access?.membershipId ? <span className="text-[0.875rem] text-muted-foreground">You</span> : null}
                          {one.invited || one.expired ? <InvitedPill person={one} /> : null}
                        </>
                      ),
                      cells: [<RoleLines key="roles" roles={rolesOf(one)} />],
                    }))}
                  />
                ) : tab === "account-team" ? <BriefEmpty title="Nobody here yet">Invite someone to look after final candidates or billing.</BriefEmpty>
                  : tab === "assessors" ? <BriefEmpty title="No assessors yet">Invite someone to interview candidates. Hiring managers can also add them from a campaign.</BriefEmpty>
                  : <BriefEmpty title="No hiring managers yet">Invite someone to run your campaigns. They pass the best people on to you.</BriefEmpty>}
              </div>

              {previousHiringManagers.length && (tab === "everyone" || tab === "hiring-managers") ? (
                <section aria-labelledby="team-left">
                  <h2 id="team-left" className="mb-1 text-[1.0625rem] font-semibold">People who&apos;ve left</h2>
                  <TeamTable
                    label="People who've left"
                    headings={["Name", "Open campaigns"]}
                    {...table}
                    rows={previousHiringManagers.map((one) => ({
                      id: one.documentId,
                      name: one.name,
                      email: one.email === one.name ? undefined : one.email,
                      cells: [
                        one.openCampaigns
                          ? <BriefFlag key="campaigns" tone="warn">{one.openCampaigns} with nobody running {one.openCampaigns === 1 ? "it" : "them"}</BriefFlag>
                          : <span key="campaigns" className="text-muted-foreground">None</span>,
                      ],
                    }))}
                  />
                </section>
              ) : null}
            </div>
          </>
        )}
      </div>

      {!summary ? null : settings.invite ? (
        <Inviting
          key={`${settings.invite} ${settings.person}`}
          start={settings.invite}
          person={member}
          members={members}
          seatSlots={seatSlots}
          left={previousHiringManagers}
          others={othersThan()}
          returnTo={member ? `team-${member.id}` : INVITE}
          onClose={close}
        />
      )
        : member ? <MemberPanel key={member.id} member={member} others={othersThan(member.manager?.documentId)} onAddRole={(role) => invite(role, member.id)} {...panel} />
        : left ? <LeftPanel key={left.documentId} manager={left} others={othersThan(left.documentId)} onInvite={oldSeat ? () => invite(seatKey(oldSeat)) : undefined} {...panel} />
        : null}
    </>
  );
}

/** Any more than this and the pieces are too thin to count. */
const SEATS_DRAWN = 20;

/** One piece of the line for each seat: taken, invited, then free. */
function SeatLine({ total, invited, free }: { total: number; invited: number; free: number }) {
  const joined = total - invited - free;
  const parts = [
    { id: "joined", count: joined, className: "bg-[hsl(var(--brief-fill))]" },
    { id: "invited", count: invited, className: "bg-[hsl(var(--brief-fill)/0.45)]" },
    { id: "free", count: free, className: "bg-[hsl(var(--brief-track))]" },
  ];
  return (
    <div className="max-w-md py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 text-[0.9375rem]">
        <p className="font-semibold">Hiring manager seats</p>
        <p className="tabular-nums text-muted-foreground">{total - free} of {total} used{invited ? `, ${invited} invited` : ""}</p>
      </div>
      <div aria-hidden="true" className="mt-2 flex h-2 gap-1">
        {parts.flatMap(({ id, count, className }) => (total > SEATS_DRAWN
          ? count ? [<span key={id} className={cn("rounded-full", className)} style={{ flexGrow: count }} />] : []
          : Array.from({ length: count }, (_, index) => <span key={`${id}-${index}`} className={cn("flex-1 rounded-full", className)} />)))}
      </div>
    </div>
  );
}

/** Goes by how the team was when it opened: sending an invitation changes who's here and which seats are free. */
function Inviting({ start, person, members, seatSlots, left, others, returnTo, onClose }: Pick<React.ComponentProps<typeof InvitePanel>, "start" | "person" | "members" | "seatSlots" | "others" | "returnTo" | "onClose"> & { left: readonly ClientHiringManagerSeat[] }) {
  const [opened] = useState({ person, members, seatSlots, left, others, returnTo });
  return (
    <InvitePanel
      start={start}
      {...opened}
      leftBehind={(seat) => opened.left.find(({ openCampaigns, seatNumber }) => openCampaigns > 0 && seatNumber === seat.seatNumber)}
      onClose={onClose}
    />
  );
}
