"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { WhoTakesOver } from "@/components/dashboard/client/client-campaign-handover";
import { BothRolesAlert, InviteLink, Problem } from "@/components/dashboard/client/client-invite-parts";
import { AreaChoices, PresetButton, Presets } from "@/components/dashboard/client/client-portal-users";
import { CheckedInput, emailProblem, goToProblem } from "@/components/dashboard/client/portal/checked-field";
import { SidePanel } from "@/components/dashboard/client/portal/side-panel";
import type { TeamPanelProps } from "@/components/dashboard/client/portal/team-table";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useClientPortal } from "@/context/client-portal-provider";
import { switchRole } from "@/lib/auth/my-roles";
import type { BothRolesQuestion, SeatSlot } from "@/hooks/use-client-portal";
import type { ClientArea } from "@/lib/client/areas";
import { type EmptySeat, openSeats, seatExpired, seatKey, type TeamMember } from "@/lib/client/team";
import { cn } from "@/lib/utils";
import type { ClientHiringManagerSeat } from "@/types/client-portal";

const NEW_PERSON = "new";
/** Any more than this and only the ones they can use are listed. */
const SEATS_SHOWN = 6;
const problemText = (problem: unknown, fallback: string) => (problem instanceof Error ? problem.message : fallback);
const campaignsOf = ({ name, openCampaigns: count }: ClientHiringManagerSeat) => `${name}'s ${count === 1 ? "campaign" : `${count} campaigns`}`;

/** What each invitation gave back. The links can't be read again later. */
type Gone = { link: string | null; /** Set when it's their own, which they have straight away. */ roleId?: string };
type Sent = { manager?: Gone & { seat: string }; account?: Gone; assessor?: Gone };
const ROLE_NAMES = { manager: "assessment team", account: "account team", assessor: "assessor" } as const;
const list = new Intl.ListFormat("en-GB");
/** Says which invitations went, when the rest didn't. */
function partlySent(sent: Sent, self: boolean) {
  if (self) return sent.manager ? "You're a hiring manager now, but the rest wasn't added." : sent.assessor ? "You're an assessor now, but the rest wasn't added." : null;
  const names = (["manager", "account", "assessor"] as const).filter((role) => sent[role]).map((role) => ROLE_NAMES[role]);
  return names.length ? `The ${list.format(names)} ${names.length === 1 ? "invite was" : "invites were"} sent, but the rest wasn't.` : null;
}

/**
 * Invites someone, in one role or several. Each role is its own invitation, so
 * one can go and the other fail: what's sent stays sent, and the rest is tried again.
 * An owner who chooses themselves has the role straight away, with no email.
 */
export function InvitePanel({ start, person, members, seatSlots, leftBehind, others, returnTo, onClose }: Omit<TeamPanelProps, "onDone"> & {
  /** What was asked for: a role, or a seat. */
  start: string;
  /** Someone who's here already and is getting another role. */
  person?: TeamMember;
  members: readonly TeamMember[];
  seatSlots: readonly SeatSlot[];
  /** Who had a seat last, if their campaigns are still waiting. */
  leftBehind: (seat: EmptySeat) => ClientHiringManagerSeat | undefined;
  /** Who else could have those campaigns. */
  others: readonly ClientHiringManagerSeat[];
}) {
  const { access, isMainOwner, canHaveAssessors, addOwnRole, inviteAssessor, invitePortalUser, moveCampaigns, sendSeatInvite } = useClientPortal();
  const { free, pending } = openSeats(seatSlots);
  const usable = [...free, ...pending];

  const [email, setEmail] = useState(person?.email ?? "");
  const [wantsSeat, setWantsSeat] = useState(start === "hiring-manager" || start.startsWith("seat-"));
  const [wantsAccount, setWantsAccount] = useState(start === "account-team" || start === "recruitment");
  const [wantsAssessor, setWantsAssessor] = useState(start === "assessor" && canHaveAssessors);
  // Whoever joins a seat takes over the campaigns left in it, so start with another one if there is one.
  const [chosenSeat, setChosenSeat] = useState(() => {
    const seat = usable.find((one) => seatKey(one) === start) ?? free.find((one) => !leftBehind(one)) ?? free[0];
    return seat ? seatKey(seat) : "";
  });
  const [newOwnerId, setNewOwnerId] = useState(NEW_PERSON);
  const [owner, setOwner] = useState(false);
  const [areas, setAreas] = useState<ClientArea[]>(start === "recruitment" ? ["final_candidates"] : []);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<BothRolesQuestion | null>(null);
  /** An owner has allowed both roles, so trying again doesn't ask again. */
  const [allowedBoth, setAllowedBoth] = useState(false);
  /** Who has the campaigns now, if they've been moved. */
  const [moved, setMoved] = useState<{ to: string; what: string } | null>(null);
  const [sent, setSent] = useState<Sent>({});
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);

  // It's at the end of a long form, so bring it into view.
  useEffect(() => {
    if (question || error) form.current?.querySelector('[role="alert"]:last-of-type')?.scrollIntoView({ block: "nearest" });
  }, [question, error]);

  const to = email.trim();
  const known = person ?? members.find((one) => one.email.toLowerCase() === to.toLowerCase());
  const me = access?.isOwner ? members.find(({ user }) => user && !user.invited && user.id === access.membershipId) : undefined;
  const self = Boolean(me && known?.id === me.id);
  /** Their own invitation, which they can take up here. */
  const mySeat = self ? known?.seatInvite : undefined;
  const hasSeat = Boolean(known?.manager || (known?.seatInvite && !self)) && !sent.manager;
  // An invitation that ran out can be sent again.
  const hasAccount = Boolean(known?.user && !known.user.expired) && !sent.account;
  const hasAssessor = Boolean(known?.assessor && !(self ? known.assessor.invited : known.assessor.expired)) && !sent.assessor;
  const givesSeat = wantsSeat && !hasSeat;
  const givesAccount = wantsAccount && !hasAccount;
  const givesAssessor = wantsAssessor && canHaveAssessors && !hasAssessor;
  const seat = mySeat ?? usable.find((one) => seatKey(one) === chosenSeat);
  const left = seat && leftBehind(seat);
  const newOwner = moved ? undefined : others.find(({ documentId }) => documentId === newOwnerId);
  const someSent = Boolean(sent.manager || sent.account || sent.assessor);
  const finished = someSent && (!givesSeat || Boolean(sent.manager)) && (!givesAccount || Boolean(sent.account)) && (!givesAssessor || Boolean(sent.assessor));

  // An answer is about what was sent, so it goes when anything changes.
  const clear = () => {
    setError(null);
    setQuestion(null);
    setAllowedBoth(false);
  };
  /** Changes something, and takes away what was said about it before. */
  const on = <T,>(set: (value: T) => void) => (value: T) => { set(value); clear(); };

  const roleProblem = givesSeat || givesAccount || givesAssessor ? null
    : hasSeat && hasAccount && (hasAssessor || !canHaveAssessors) ? `${self ? "You" : "They"} already do all of these.`
    : "Choose at least one.";
  const seatProblem = givesSeat && !sent.manager && !seat ? (usable.length ? "Choose a seat." : "Every seat is in use. Add one, or untick Assessment team.") : null;
  const areaProblem = givesAccount && !sent.account && !owner && !areas.length ? "Choose what they can open." : null;

  const send = async (allowBothRoles = allowedBoth) => {
    setError(null);
    setQuestion(null);
    setAllowedBoth(allowBothRoles);
    if (emailProblem(to) || roleProblem || seatProblem || areaProblem) {
      setTried(true);
      goToProblem(form.current);
      return;
    }
    // The backend asks this too, but by then one of the two would have gone.
    const decides = givesAccount ? !owner && areas.includes("final_candidates") : known?.user?.areas.includes("final_candidates");
    if (decides && (givesSeat || hasSeat) && !allowBothRoles) return setQuestion({ canAllow: access?.isOwner ?? false });

    setBusy(true);
    let went = sent;
    try {
      if (givesSeat && seat && !went.manager) {
        if (left && newOwner) {
          // First, or whoever is invited could join and find them there.
          await moveCampaigns(left, newOwner);
          setMoved({ to: newOwner.name, what: campaignsOf(left) });
        }
        const result = self
          ? await addOwnRole({ role: "hiring_manager", seatNumber: seat.seatNumber, allowBothRoles })
          : await sendSeatInvite(seat.label, to, seat.accessCode?.status === "reserved" ? seat.accessCode.documentId : undefined, allowBothRoles);
        if (result.bothRoles) return setQuestion(result.bothRoles);
        went = { ...went, manager: { link: result.inviteAcceptUrl, roleId: result.roleId, seat: seat.label } };
        setSent(went);
      }
      if (givesAccount && !went.account) {
        const result = await invitePortalUser(owner ? { email: to, owner } : { email: to, owner, areas, allowBothRoles });
        if (result.bothRoles) return setQuestion(result.bothRoles);
        went = { ...went, account: { link: result.inviteAcceptUrl } };
        setSent(went);
      }
      if (givesAssessor && !went.assessor) {
        const result = self ? await addOwnRole({ role: "assessor" }) : { inviteAcceptUrl: await inviteAssessor(to) };
        if (!result.bothRoles) setSent({ ...went, assessor: { link: result.inviteAcceptUrl, roleId: "roleId" in result ? result.roleId : undefined } });
      }
    } catch (problem) {
      setError([partlySent(went, self), problemText(problem, self ? "We couldn't give you that role." : "We couldn't send the invite.")].filter(Boolean).join(" "));
    } finally {
      setBusy(false);
    }
  };

  const links = (
    <>
      {moved ? <p role="status" className="text-[0.9375rem]">{moved.to} has taken over {moved.what}.</p> : null}
      {sent.manager ? <SentInvite title={`Assessment team, ${sent.manager.seat}`} link={sent.manager.link} /> : null}
      {sent.account ? <SentInvite title="Account team" link={sent.account.link} /> : null}
      {sent.assessor ? <SentInvite title="Assessor" link={sent.assessor.link} /> : null}
    </>
  );
  if (finished && self) {
    return (
      <SidePanel title="You have another role" keep returnTo={returnTo} onClose={onClose} foot={<Button type="button" variant="outline" className="h-10 w-full" onClick={onClose}>Done</Button>}>
        <div className="space-y-6">
          {moved ? <p role="status" className="text-[0.9375rem]">{moved.to} has taken over {moved.what}.</p> : null}
          {sent.manager ? <OwnRole title="Hiring manager" about={`${sent.manager.seat} is yours. You can set up campaigns now.`} action="Open hiring manager" roleId={sent.manager.roleId} /> : null}
          {sent.assessor ? <OwnRole title="Assessor" about="You'll see your interviews once a hiring manager adds you to a campaign. If you're one too, you can add yourself." action="Open interviews" roleId={sent.assessor.roleId} /> : null}
          <p className="text-[0.9375rem] text-muted-foreground">You can switch at any time from your name at the foot of the menu.</p>
        </div>
      </SidePanel>
    );
  }
  if (finished) {
    return (
      <SidePanel title={`${person?.name ?? to} is invited`} keep returnTo={returnTo} onClose={onClose} foot={<Button type="button" className="h-10 w-full" onClick={onClose}>Done</Button>}>
        <div className="space-y-5">
          {[sent.manager, sent.account, sent.assessor].filter(Boolean).length > 1 ? <p>They&apos;ll get an email for each role, and need to accept each one. They use the same sign-in for everything.</p> : null}
          {links}
        </div>
      </SidePanel>
    );
  }

  const started = Boolean((to && !person && !self) || owner || (areas.length && start !== "recruitment") || newOwner || someSent);
  return (
    <SidePanel
      title={self ? "Give yourself another role" : person ? `Give ${person.name} another role` : "Invite someone"}
      about={self ? "You'll have it straight away. There's no email to accept." : person ? person.email : "They get an email with a link to join. You can also copy the link and send it yourself."}
      returnTo={returnTo}
      onClose={onClose}
      busy={busy}
      unsaved={started ? {
        title: self ? "Leave without adding the rest?" : "Leave without sending the invite?",
        about: someSent ? partlySent(sent, self)!
          : self ? "Nothing has been added yet, and what you've chosen will be lost."
          : !to ? "Nobody has been invited yet, and what you've chosen will be lost."
          : emailProblem(to) ? `${to} isn't a full email address, and nobody has been invited yet.`
          : `${person?.name ?? to} hasn't been invited yet.`,
      } : null}
      foot={<Button type="submit" form={formId} className="h-10 w-full" disabled={busy}>{self ? (busy ? "Adding…" : "Add") : busy ? "Sending…" : "Send invite"}</Button>}
    >
      <form ref={form} id={formId} noValidate className="space-y-6" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        {person ? null : (
          <CheckedInput label="Email address" type="email" autoFocus autoComplete="off" placeholder="name@company.com" problem={emailProblem(email)} tried={tried} disabled={busy || someSent} value={email} onChange={on(setEmail)} />
        )}
        {!person && me && !self && !to && !(me.manager && (!canHaveAssessors || (me.assessor && !me.assessor.invited))) ? (
          <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={() => { setEmail(me.email); clear(); form.current?.querySelector<HTMLInputElement>('input[type="email"]')?.focus(); }}>Give yourself a role instead</Button>
        ) : null}
        {self ? null : links}

        <fieldset disabled={busy} className="space-y-3">
          <legend className="font-semibold">What will {self ? "you" : "they"} do?</legend>
          <Role
            title="Assessment team"
            about={`Hiring managers, who run campaigns and pass the best people on. ${free.length ? `${free.length} of ${seatSlots.length} ${seatSlots.length === 1 ? "seat" : "seats"} free.` : "No seats free."}`}
            has={known?.manager ? `${self ? "You already have" : "Already has"} ${known.manager.seatLabel ?? "a seat"}.` : hasSeat ? `Already invited to ${known?.seatInvite?.label}.` : null}
            on={wantsSeat}
            locked={Boolean(sent.manager)}
            wrong={tried && Boolean(roleProblem)}
            onChange={on(setWantsSeat)}
          >
            {sent.manager ? null : mySeat || usable.length ? (
              <>
                {mySeat ? <p className="text-[0.9375rem]">You&apos;ve been invited to {mySeat.label}, so you&apos;ll have that one.</p> : <Seats slots={seatSlots} usable={usable} leftBehind={leftBehind} value={chosenSeat} onChange={on((next: string) => { setChosenSeat(next); setNewOwnerId(NEW_PERSON); })} />}
                {left && !moved ? (others.length
                  ? <WhoTakesOver label={`Who takes over ${campaignsOf(left)}?`} first={{ key: NEW_PERSON, name: self ? "You" : "The person you're inviting" }} people={others} value={newOwnerId} onChange={on(setNewOwnerId)} disabled={busy} />
                  : <p className="text-[0.9375rem]">{self ? "You" : "They"}&apos;ll take over {campaignsOf(left)}.</p>) : null}
              </>
            ) : <SeatsFull self={self} />}
          </Role>
          {self ? null : <Role
            title="Account team"
            about="Looks after final candidates, the team or billing in this portal."
            has={hasAccount ? `Already ${known?.user?.invited ? "invited" : "on it"}. Click their name on Team to change what they can open.` : null}
            on={wantsAccount}
            locked={Boolean(sent.account)}
            wrong={tried && Boolean(roleProblem)}
            onChange={on(setWantsAccount)}
          >
            <Presets areas={owner ? null : areas} onChoose={on((next: ClientArea[]) => { setOwner(false); setAreas(next); })} onCustom={() => { setOwner(false); clear(); }}>
              {isMainOwner ? <PresetButton pressed={owner} onClick={() => { setOwner(true); clear(); }}>Sub-owner</PresetButton> : null}
            </Presets>
            {owner ? (
              <p className="text-[0.9375rem] text-muted-foreground">
                Sub-owners can open everything and give people access, but they can&apos;t change you or other sub-owners. You can change or remove them at any time. Final candidates and reports stay off until they switch them on.
              </p>
            ) : <AreaChoices areas={areas} had={[]} onChange={on(setAreas)} />}
          </Role>}
          {canHaveAssessors ? (
            <Role
              title="Assessor"
              about="Interviews candidates. Hiring managers choose which campaigns, and it doesn't take a seat."
              has={hasAssessor ? (self ? "You're already an assessor." : `Already ${known?.assessor?.invited ? "invited" : "an assessor"}.`) : null}
              on={wantsAssessor}
              locked={Boolean(sent.assessor)}
              wrong={tried && Boolean(roleProblem)}
              onChange={on(setWantsAssessor)}
            />
          ) : null}
        </fieldset>

        <Problem text={error ?? (tried ? roleProblem ?? seatProblem ?? areaProblem : null)} />
        {question ? (
          <BothRolesAlert
            title={self ? "You'd be a hiring manager and see final candidates." : `${person?.name ?? to} would be a hiring manager and see final candidates.`}
            allowText={self
              ? "That isn't usual, because you would decide on candidates you put forward. You can allow it, and it will show in the activity log."
              : "That isn't usual, because they would decide on candidates they put forward. You can allow it, and it will show on their record."}
            refuseText={`Only an owner can allow that. ${someSent ? "The rest wasn't sent." : "Nothing was sent."}`}
            action={self ? "Allow both and add" : "Allow both and send invite"}
            canAllow={question.canAllow}
            busy={busy}
            onAllow={() => void send(true)}
          />
        ) : null}
      </form>
    </SidePanel>
  );
}

function SentInvite({ title, link }: { title: string; link: string | null }) {
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="font-semibold">{title}</h3>
      {link ? <InviteLink url={link} /> : <p className="text-[0.9375rem]">Invitation sent. They&apos;ll get an email with a link to join.</p>}
    </section>
  );
}

/** A role they've just given themselves, and the way into it. */
function OwnRole({ title, about, action, roleId }: { title: string; about: string; action: string; roleId?: string }) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setOpening(true);
    setError(null);
    try {
      await switchRole(roleId!);
    } catch (problem) {
      setError(problemText(problem, "We couldn't switch your role."));
      setOpening(false);
    }
  };
  return (
    <section aria-label={title}>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-[0.9375rem]">{about}</p>
      {roleId ? <Button type="button" className="mt-3 h-10" disabled={opening} onClick={() => void open()}>{opening ? "Opening…" : action}</Button> : null}
      <Problem text={error} />
    </section>
  );
}

/** One thing they could do. What it needs opens underneath. */
function Role({ title, about, has, on, locked = false, wrong, onChange, children }: {
  title: string;
  about: string;
  /** Why it can't be given, if they have it. */
  has: string | null;
  on: boolean;
  /** It's been sent, so it can't be taken back here. */
  locked?: boolean;
  wrong: boolean;
  onChange: (on: boolean) => void;
  children?: ReactNode;
}) {
  const id = useId();
  const open = on && !has;
  return (
    <div className={cn("rounded-xl border transition-colors", open ? "border-primary" : "border-border")}>
      <div className="flex items-start gap-3 px-4 py-3.5">
        <Checkbox id={id} aria-describedby={`${id}-about`} aria-invalid={wrong && !has ? true : undefined} className="mt-0.5 h-5 w-5" checked={open} disabled={Boolean(has) || locked} onCheckedChange={(next) => onChange(next === true)} />
        <div className="min-w-0 flex-1">
          <Label htmlFor={id} className="block cursor-pointer text-[1rem] font-semibold leading-6">{title}</Label>
          <p id={`${id}-about`} className="text-[0.875rem] text-muted-foreground">{has ?? about}</p>
        </div>
      </div>
      {open && !locked && children ? <div className="ctrl-swap space-y-5 border-t border-border px-4 py-4">{children}</div> : null}
    </div>
  );
}

/** Every seat, who has it, and which can be used. */
function Seats({ slots, usable, leftBehind, value, onChange }: {
  slots: readonly SeatSlot[];
  usable: readonly EmptySeat[];
  leftBehind: (seat: EmptySeat) => ClientHiringManagerSeat | undefined;
  value: string;
  onChange: (seat: string) => void;
}) {
  const id = useId();
  const taken = slots.length - usable.length;
  const shown: readonly SeatSlot[] = slots.length > SEATS_SHOWN ? usable : slots;
  const chosen = usable.find((seat) => seatKey(seat) === value);
  const replaces = chosen?.accessCode?.invitedEmail;
  const about = (slot: SeatSlot) => {
    if (slot.type === "occupied") return slot.manager.name;
    if (slot.accessCode?.invitedEmail) return seatExpired(slot) ? "Invitation expired" : "Invited";
    const left = leftBehind(slot);
    return left ? `Free, was ${left.name}'s` : "Free";
  };
  return (
    <div>
      <p id={id} className="font-semibold">Which seat?</p>
      <RadioGroup aria-labelledby={id} value={value} onValueChange={onChange} className="mt-2 grid max-h-64 grid-cols-2 gap-2 overflow-y-auto p-0.5">
        {shown.map((slot) => {
          const key = seatKey(slot);
          const used = slot.type === "occupied";
          return (
            <Label
              key={key}
              htmlFor={`${id}-${key}`}
              className={cn(
                "flex min-w-0 items-start gap-2.5 rounded-lg border px-3 py-2.5 font-normal leading-snug transition-colors",
                used ? "border-dashed border-border text-muted-foreground" : "cursor-pointer border-[hsl(var(--brief-button-border))] hover:bg-muted/60",
                key === value && "border-primary bg-primary/10",
              )}
            >
              <RadioGroupItem id={`${id}-${key}`} value={key} disabled={used} className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                <span className="block text-[0.9375rem] font-semibold">{slot.label}</span>
                <span className="line-clamp-2 break-words text-[0.875rem] text-muted-foreground">{about(slot)}</span>
              </span>
            </Label>
          );
        })}
      </RadioGroup>
      {replaces ? <p className="mt-2 break-words text-[0.875rem] text-muted-foreground">This cancels the invitation to {replaces}.</p> : null}
      {shown !== slots && taken ? <p className="mt-2 text-[0.875rem] tabular-nums text-muted-foreground">{taken} other {taken === 1 ? "seat is" : "seats are"} in use.</p> : null}
    </div>
  );
}

/** Says how to get another seat. */
function SeatsFull({ self }: { self: boolean }) {
  const { can, portalUsers, summary } = useClientPortal();
  const limit = summary?.seats?.limit ?? 0;
  const canAdd = portalUsers.filter(({ areas, invited }) => !invited && areas.includes("billing")).map(({ name }) => name);
  return (
    <div className="space-y-2 text-[0.9375rem]">
      <p className="font-semibold">{limit ? `${limit === 1 ? "Your only seat is" : `All ${limit} seats are`} in use` : "Your contract doesn't include any seats"}</p>
      <p className="text-muted-foreground">
        {can("billing") ? `Add a seat, then come back${self ? "" : " to invite them"}.`
          : canAdd.length ? `Ask ${new Intl.ListFormat("en-GB", { type: "disjunction" }).format(canAdd)} to add a seat. They look after Billing.`
          : "Ask someone with Billing access to add a seat."}
        {limit ? " You can also release the seat of someone who has left." : ""}
      </p>
      {can("billing") ? <Button asChild variant="outline" className="h-10"><Link href="/client-dashboard/billing/add">Add a seat in Billing</Link></Button> : null}
    </div>
  );
}
