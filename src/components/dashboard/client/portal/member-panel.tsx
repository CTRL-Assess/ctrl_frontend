"use client";

import { useId, useState } from "react";
import { BriefPill } from "@/components/dashboard/brief/brief-ui";
import { CopyEmail, Part } from "@/components/dashboard/brief/candidate-quick-look";
import { MoveCampaigns, ReleaseSeatDialog, seatName } from "@/components/dashboard/client/client-campaign-handover";
import { BothRolesAlert, InviteLink, Problem } from "@/components/dashboard/client/client-invite-parts";
import { accessText, AreaChoices, PresetButton, Presets } from "@/components/dashboard/client/client-portal-users";
import { RemovePersonDialog } from "@/components/dashboard/client/client-remove-person";
import { SidePanel } from "@/components/dashboard/client/portal/side-panel";
import { InvitedPill, type TeamPanelProps } from "@/components/dashboard/client/portal/team-table";
import { Button } from "@/components/ui/button";
import { useClientPortal } from "@/context/client-portal-provider";
import type { BothRolesQuestion } from "@/hooks/use-client-portal";
import { CLIENT_AREAS, type ClientArea, OWNER_CHOICES, ownerTitle, sameAreas } from "@/lib/client/areas";
import { type EmptySeat, seatExpired, type TeamMember } from "@/lib/client/team";
import type { ClientHiringManagerSeat, ClientPerson } from "@/types/client-portal";

const problemText = (problem: unknown, fallback: string) => (problem instanceof Error ? problem.message : fallback);
export const campaignCount = (count: number) => (count === 0 ? "No open campaigns" : count === 1 ? "1 open campaign" : `${count} open campaigns`);

/** Everything one person does here, each with its own way to change or end it. */
export function MemberPanel({ member, others, returnTo, onClose, onDone, onAddRole }: TeamPanelProps & {
  member: TeamMember;
  /** Who could take over their campaigns. */
  others: ClientHiringManagerSeat[];
  onAddRole: (role: "hiring-manager" | "account-team" | "assessor") => void;
}) {
  const { access, isMainOwner, canHaveAssessors, releaseHiringManager, setPortalUserAreas } = useClientPortal();
  const { assessor, manager, name, seatInvite, user } = member;
  const [areas, setAreas] = useState(user?.areas ?? []);
  const [owner, setOwner] = useState(user?.isOwner ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<BothRolesQuestion | null>(null);
  const [asking, setAsking] = useState<"release" | "user" | "assessor" | null>(null);
  const formId = useId();
  const isMe = Boolean(user && !user.invited && user.id === access?.membershipId);
  // Only the main owner can change another owner, and only owners can change themselves.
  const canChange = Boolean(user) && (isMe ? Boolean(access?.isOwner) : isMainOwner || !user?.isOwner);
  /** Owners take up a role of their own straight away, so their invitations don't need an email. */
  const canTakeUp = isMe && Boolean(access?.isOwner);
  const editing = canChange && !user?.invited;
  const changed = Boolean(user) && (owner !== user!.isOwner || !sameAreas(areas, user!.areas));

  const canAdd = [
    ...(manager || seatInvite ? [] : [{ role: "hiring-manager" as const, title: "Assessment team", about: "Runs campaigns as a hiring manager. Takes a seat." }]),
    ...(user ? [] : [{ role: "account-team" as const, title: "Account team", about: "Looks after final candidates, the team or billing." }]),
    ...(assessor || !canHaveAssessors ? [] : [{ role: "assessor" as const, title: "Assessor", about: "Interviews candidates." }]),
  ];

  const choose = (next: ClientArea[], asOwner = owner) => {
    // Owners always have the rest.
    setAreas(asOwner ? CLIENT_AREAS.map(({ key }) => key).filter((key) => next.includes(key) || !OWNER_CHOICES.includes(key)) : next);
    setOwner(asOwner);
    setError(null);
    setQuestion(null);
  };
  const save = async (allowBothRoles?: boolean) => {
    if (!user) return;
    setBusy(true);
    setError(null);
    setQuestion(null);
    try {
      const asked = await setPortalUserAreas(user, areas, allowBothRoles, owner === user.isOwner ? undefined : owner);
      if (asked) setQuestion(asked);
      else onDone(isMe ? "Your access is saved." : `${name}'s access is saved.`);
    } catch (problem) {
      setError(problemText(problem, "We couldn't change their access."));
    } finally {
      setBusy(false);
    }
  };
  const removed = (person: ClientPerson) => onDone(person.invited ? `The invitation to ${person.name} is cancelled.` : `${person.name} is removed.`);

  return (
    <>
      <SidePanel
        title={name}
        about={isMe ? "You" : undefined}
        status={user?.isOwner || member.invited ? <>{user?.isOwner ? <BriefPill>{ownerTitle(user)}</BriefPill> : null}{member.invited ? <InvitedPill person={member} /> : null}</> : null}
        returnTo={returnTo}
        onClose={onClose}
        busy={busy}
        unsaved={changed ? { title: "Leave without saving?", about: isMe ? "Your access will stay as it was." : `What ${name} can open will stay as it was.` } : null}
        foot={editing ? <Button type="submit" form={formId} className="h-10 w-full" disabled={busy || areas.length === 0 || !changed}>{busy ? "Saving…" : "Save"}</Button> : undefined}
      >
        <Part title="Email"><CopyEmail email={member.email} /></Part>
        {manager ? (
          <Part title="Assessment team">
            <p className="tabular-nums">{manager.seatLabel ?? "No seat"}. {campaignCount(manager.openCampaigns)}.</p>
            <Button type="button" variant="outline" className="mt-3 h-10" disabled={busy} onClick={() => setAsking("release")}>Release seat</Button>
          </Part>
        ) : seatInvite ? (
          <Part title="Assessment team">
            {canTakeUp ? (
              <>
                <p>You&apos;ve been invited to {seatInvite.label}.</p>
                <Button type="button" variant="outline" className="mt-3 h-10" disabled={busy} onClick={() => onAddRole("hiring-manager")}>Take it up now</Button>
              </>
            ) : <SeatInvite seat={seatInvite} />}
          </Part>
        ) : null}

        {user ? (
          <Part title="Account team">
            {editing ? (
              <form id={formId} className="space-y-5" onSubmit={(event) => { event.preventDefault(); void save(); }}>
                {isMe ? null : (
                  <Presets areas={owner ? null : areas} had={user.areas} onChoose={(next) => choose(next, false)} onCustom={() => choose(areas, false)}>
                    {isMainOwner ? <PresetButton pressed={owner} onClick={() => choose(user.isOwner ? user.areas : areas, true)}>Sub-owner</PresetButton> : null}
                  </Presets>
                )}
                {owner ? (
                  <p className="text-[0.9375rem] text-muted-foreground">
                    {isMe ? "You're an owner, so you can always open everything else. Changing these is recorded in the activity log."
                      : "Sub-owners can open everything else and give people access, but they can't change you or other sub-owners. You can change this at any time."}
                  </p>
                ) : null}
                <AreaChoices areas={areas} had={user.areas} only={owner ? OWNER_CHOICES : undefined} onChange={(next) => choose(next)} />
                <Problem text={error} />
                {question ? (
                  <BothRolesAlert
                    title={isMe ? "You're also a hiring manager here." : `${name} is also a hiring manager here.`}
                    allowText="People who see final candidates usually aren't hiring managers too, because they would decide on candidates they put forward. You can allow it, and it will show on the record."
                    refuseText="Only an owner can let them see final candidates too. Nothing was changed."
                    action="Allow both and save"
                    canAllow={question.canAllow}
                    busy={busy}
                    onAllow={() => void save(true)}
                  />
                ) : null}
              </form>
            ) : (
              <>
                <p>{user.invited && !member.invited ? "Invited. " : ""}{accessText(user)}</p>
                {canChange ? null : (
                  <p className="mt-2 text-[0.9375rem] text-muted-foreground">
                    {isMe ? "You can't change your own access. Ask an owner." : "Only the main owner can change or remove an owner."}
                  </p>
                )}
              </>
            )}
            {canChange && !isMe ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {user.expired ? <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => onAddRole("account-team")}>Invite again</Button> : null}
                <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => setAsking("user")}>{user.invited ? "Cancel invitation" : "Remove from account team"}</Button>
              </div>
            ) : null}
          </Part>
        ) : null}

        {assessor ? (
          <Part title="Assessor">
            <p>{assessor.invited && !member.invited ? "Invited. " : ""}{isMe ? "You" : "They"} interview candidates. Hiring managers choose which campaigns, and it doesn&apos;t take a seat.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {canTakeUp && assessor.invited && canHaveAssessors ? <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => onAddRole("assessor")}>Take it up now</Button>
                : assessor.expired && canHaveAssessors ? <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => onAddRole("assessor")}>Invite again</Button> : null}
              <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => setAsking("assessor")}>{assessor.invited ? "Cancel invitation" : "Remove as assessor"}</Button>
            </div>
          </Part>
        ) : null}

        {canAdd.length ? (
          <Part title="Other roles">
            <ul className="divide-y divide-border rounded-xl border border-border">
              {canAdd.map(({ role, title, about }) => (
                <li key={role} className="flex items-center gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{title}</p>
                    <p className="text-[0.875rem] text-muted-foreground">{about}</p>
                  </div>
                  <Button type="button" variant="outline" className="h-10 shrink-0" disabled={busy} aria-label={`Add ${title}`} onClick={() => onAddRole(role)}>Add</Button>
                </li>
              ))}
            </ul>
          </Part>
        ) : null}
      </SidePanel>

      {asking === "release" && manager ? (
        <ReleaseSeatDialog
          manager={manager}
          others={others}
          onRelease={(newOwner) => releaseHiringManager(manager, newOwner)}
          onClose={() => setAsking(null)}
          onDone={() => onDone(`${name} is removed, and ${seatName(manager)} is free.`)}
        />
      ) : asking === "user" && user ? (
        <RemovePersonDialog person={user} text="They won't be able to open this portal any more." onClose={() => setAsking(null)} onDone={() => removed(user)} />
      ) : asking === "assessor" && assessor ? (
        <RemovePersonDialog person={assessor} text="They'll come off every campaign they interview for." onClose={() => setAsking(null)} onDone={() => removed(assessor)} />
      ) : null}
    </>
  );
}

/** Someone who hasn't taken up their seat yet. */
function SeatInvite({ seat: opened }: { seat: EmptySeat }) {
  const { sendSeatInvite } = useClientPortal();
  // As it was when it opened: sending it again replaces the invitation.
  const [seat] = useState(opened);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const again = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await sendSeatInvite(seat.label, seat.accessCode!.invitedEmail!, seat.accessCode!.status === "reserved" ? seat.accessCode!.documentId : undefined);
      if (result.bothRoles) setError("They can also see final candidates, so an owner has to allow both. Invite them again from Invite someone.");
      else setLink(result.inviteAcceptUrl);
    } catch (problem) {
      setError(problemText(problem, "We couldn't send the invite."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <p>Invited to {seat.label}. {seatExpired(seat) && !link ? "Their invitation has run out." : "They haven't joined yet."}</p>
      <Problem text={error} />
      {link ? <InviteLink url={link} /> : <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => void again()}>{busy ? "Sending…" : "Send it again"}</Button>}
      <p className="text-[0.875rem] text-muted-foreground">To give this seat to someone else, choose it in Invite someone.</p>
    </div>
  );
}

/** Someone who had a seat, and any campaigns still waiting for a new owner. */
export function LeftPanel({ manager, others, returnTo, onClose, onDone, onInvite }: TeamPanelProps & {
  manager: ClientHiringManagerSeat;
  others: ClientHiringManagerSeat[];
  /** Left out when their old seat isn't free. */
  onInvite?: () => void;
}) {
  const { moveCampaigns } = useClientPortal();
  return (
    <SidePanel title={manager.name} about="Hiring manager who has left" returnTo={returnTo} onClose={onClose}>
      <Part title="Email"><CopyEmail email={manager.email} /></Part>
      <Part title="Open campaigns">
        {manager.openCampaigns ? (
          <MoveCampaigns
            from={manager}
            others={others}
            onInvite={onInvite}
            onMove={async (to) => {
              await moveCampaigns(manager, to);
              onDone(`${to.name} has taken over ${manager.name}'s ${manager.openCampaigns === 1 ? "campaign" : "campaigns"}.`);
            }}
          />
        ) : <p>None</p>}
      </Part>
    </SidePanel>
  );
}
