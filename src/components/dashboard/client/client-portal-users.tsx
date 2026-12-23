"use client";

import { useId, useState } from "react";
import { UserCog, UserPlus } from "lucide-react";
import { BothRolesAlert, InviteLink } from "@/components/dashboard/client/client-invite-parts";
import { portalAlertErrorClass } from "@/components/dashboard/portal/portal-design-tokens";
import { PortalPanel, PortalSectionHeader } from "@/components/dashboard/portal/portal-ui";
import { PortalSidePanel } from "@/components/dashboard/portal/portal-workspace-ui";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClientPortal } from "@/context/client-portal-provider";
import type { BothRolesQuestion } from "@/hooks/use-client-portal";
import {
  areaLabel,
  CLIENT_AREAS,
  CLIENT_PRESETS,
  OWNER_CHOICES,
  sameAreas,
  toggleArea,
  type ClientArea,
} from "@/lib/client/areas";
import { cn } from "@/lib/utils";
import type { ClientPortalUser } from "@/types/client-portal";

const problemText = (problem: unknown, fallback: string) =>
  problem instanceof Error ? problem.message : fallback;

/** "Billing, Agreement", or what's missing for someone who has nearly everything. */
function accessText({ areas, isOwner, invited }: ClientPortalUser) {
  const missing = CLIENT_AREAS.filter(({ key }) => !areas.includes(key));
  if (missing.length === 0) return "Everything";
  if (isOwner) {
    if (invited) return "Everything, once they switch on final candidates";
    return `Everything except ${missing.map(({ label }) => label.toLowerCase()).join(" and ")}`;
  }
  return areas.map(areaLabel).join(", ");
}

/** Who can open the client portal, and what each of them can open in it. */
export function ClientPortalUsers() {
  const { access, portalUsers } = useClientPortal();
  const [panel, setPanel] = useState<"invite" | ClientPortalUser | null>(null);
  const [removing, setRemoving] = useState<ClientPortalUser | null>(null);
  const isMe = (user: ClientPortalUser) => !user.invited && user.id === access?.membershipId;
  // Only an owner can change an owner, and nobody else can change themselves.
  const canChange = (user: ClientPortalUser) =>
    access?.isOwner || (!user.isOwner && !isMe(user));

  return (
    <PortalPanel>
      <div className="space-y-4 p-6">
        <PortalSectionHeader
          title="Client portal"
          description="Who can sign in to this portal, and what each person can open."
          action={
            <Button type="button" className="h-11 gap-2 sm:h-9" onClick={() => setPanel("invite")}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Invite someone
            </Button>
          }
        />
        <ul className="divide-y divide-border" aria-label="Client portal users">
          {portalUsers.map((user) => (
            <li
              key={user.id}
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 break-all text-sm font-semibold text-foreground">
                  {user.name}
                  {isMe(user) ? <span className="font-normal text-muted-foreground">You</span> : null}
                  {user.isOwner ? <Badge variant="outline">Owner</Badge> : null}
                  {user.invited ? <Badge variant="outline">Invited</Badge> : null}
                </div>
                {user.invited ? null : (
                  <p className="break-all text-sm text-muted-foreground">{user.email}</p>
                )}
                <p className="text-sm text-muted-foreground">Can open: {accessText(user)}</p>
              </div>
              {canChange(user) ? (
                <div className="flex shrink-0 flex-wrap gap-2">
                  {user.invited ? null : (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 sm:h-9"
                      aria-label={`Change access for ${user.name}`}
                      onClick={() => setPanel(user)}
                    >
                      Change access
                    </Button>
                  )}
                  {isMe(user) ? null : (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 sm:h-9"
                      aria-label={
                        user.invited ? `Cancel the invitation to ${user.name}` : `Remove ${user.name}`
                      }
                      onClick={() => setRemoving(user)}
                    >
                      {user.invited ? "Cancel invitation" : "Remove"}
                    </Button>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
      {panel === "invite" ? <InvitePanel onClose={() => setPanel(null)} /> : null}
      {panel && panel !== "invite" ? (
        <ChangePanel user={panel} isMe={isMe(panel)} onClose={() => setPanel(null)} />
      ) : null}
      {removing ? <RemoveDialog user={removing} onClose={() => setRemoving(null)} /> : null}
    </PortalPanel>
  );
}

function InvitePanel({ onClose }: { onClose: () => void }) {
  const { access, invitePortalUser } = useClientPortal();
  const [email, setEmail] = useState("");
  const [owner, setOwner] = useState(false);
  const [areas, setAreas] = useState<ClientArea[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<BothRolesQuestion | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const emailId = useId();

  // An answer is about what was sent, so it goes when anything changes.
  const clear = () => {
    setError(null);
    setQuestion(null);
  };
  const send = async (allowBothRoles = false) => {
    clear();
    setBusy(true);
    try {
      const to = email.trim();
      const result = await invitePortalUser(
        owner ? { email: to, owner } : { email: to, owner, areas, allowBothRoles },
      );
      if (result.bothRoles) setQuestion(result.bothRoles);
      else setLink(result.inviteAcceptUrl);
    } catch (problem) {
      setError(problemText(problem, "The invitation could not be sent."));
    } finally {
      setBusy(false);
    }
  };

  if (link) {
    return (
      <PortalSidePanel
        open
        onOpenChange={(open) => !open && onClose()}
        title={`${email.trim()} is invited`}
        icon={UserPlus}
      >
        <div className="space-y-6">
          <InviteLink url={link} />
          <Button type="button" className="h-11 w-full" onClick={onClose}>
            Done
          </Button>
        </div>
      </PortalSidePanel>
    );
  }
  return (
    <PortalSidePanel
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title="Invite to the client portal"
      description="They get an email with a link to join."
      icon={UserPlus}
    >
      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor={emailId}>Email address</Label>
          <Input
            id={emailId}
            type="email"
            required
            autoComplete="off"
            className="h-11"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              clear();
            }}
          />
        </div>
        <Presets
          areas={owner ? null : areas}
          onChoose={(next) => {
            setOwner(false);
            setAreas(next);
            clear();
          }}
        >
          {access?.isOwner ? (
            <PresetButton
              pressed={owner}
              onClick={() => {
                setOwner(true);
                clear();
              }}
            >
              Owner
            </PresetButton>
          ) : null}
        </Presets>
        {owner ? (
          <p className="text-sm text-muted-foreground">
            Owners can open everything and give anyone access. Only another owner can change or
            remove them. Final candidates and reports stay off until they switch them on.
          </p>
        ) : (
          <AreaChoices
            areas={areas}
            had={[]}
            onChange={(next) => {
              setAreas(next);
              clear();
            }}
          />
        )}
        <Problem text={error} />
        {question ? (
          <BothRolesAlert
            title={`${email.trim()} is already a hiring manager here.`}
            allowText="People who see final candidates usually aren't hiring managers too, because they would decide on candidates they put forward. You can allow it, and it will show on their record."
            refuseText="Only an owner can let them see final candidates too. Nothing was sent."
            action="Allow both and send invitation"
            canAllow={question.canAllow}
            busy={busy}
            onAllow={() => void send(true)}
          />
        ) : null}
        <Button
          type="submit"
          className="h-11 w-full"
          disabled={busy || !email.trim() || (!owner && areas.length === 0)}
        >
          {busy ? "Sending…" : "Send invitation"}
        </Button>
      </form>
    </PortalSidePanel>
  );
}

function ChangePanel({
  user,
  isMe,
  onClose,
}: {
  user: ClientPortalUser;
  isMe: boolean;
  onClose: () => void;
}) {
  const { setPortalUserAreas } = useClientPortal();
  const [areas, setAreas] = useState(user.areas);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<BothRolesQuestion | null>(null);

  const choose = (next: ClientArea[]) => {
    setAreas(next);
    setError(null);
    setQuestion(null);
  };
  const save = async (allowBothRoles?: boolean) => {
    setBusy(true);
    setError(null);
    setQuestion(null);
    try {
      const asked = await setPortalUserAreas(user, areas, allowBothRoles);
      if (asked) setQuestion(asked);
      else onClose();
    } catch (problem) {
      setError(problemText(problem, "Their access could not be changed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalSidePanel
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title={isMe ? "Your access" : `What ${user.name} can open`}
      description={user.email}
      icon={UserCog}
    >
      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {user.isOwner ? (
          <p className="text-sm text-muted-foreground">
            {isMe ? "You're an owner, so you" : "They're an owner, so they"} can always open
            everything else. Changing these is recorded in the activity log.
          </p>
        ) : (
          <Presets areas={areas} had={user.areas} onChoose={choose} />
        )}
        <AreaChoices
          areas={areas}
          had={user.areas}
          only={user.isOwner ? OWNER_CHOICES : undefined}
          onChange={choose}
        />
        <Problem text={error} />
        {question ? (
          <BothRolesAlert
            title={isMe ? "You're also a hiring manager here." : `${user.name} is also a hiring manager here.`}
            allowText="People who see final candidates usually aren't hiring managers too, because they would decide on candidates they put forward. You can allow it, and it will show on the record."
            refuseText="Only an owner can let them see final candidates too. Nothing was changed."
            action="Allow both and save"
            canAllow={question.canAllow}
            busy={busy}
            onAllow={() => void save(true)}
          />
        ) : null}
        <Button
          type="submit"
          className="h-11 w-full"
          disabled={busy || areas.length === 0 || sameAreas(areas, user.areas)}
        >
          {busy ? "Saving…" : "Save"}
        </Button>
      </form>
    </PortalSidePanel>
  );
}

/** Quick starting points. The tick boxes underneath show, and can change, what each one means. */
function Presets({
  areas,
  had = [],
  onChoose,
  children,
}: {
  /** Null when something other than a preset is chosen. */
  areas: readonly ClientArea[] | null;
  had?: readonly ClientArea[];
  onChoose: (areas: ClientArea[]) => void;
  children?: React.ReactNode;
}) {
  const canGive = useCanGive(had);
  const label = useId();
  return (
    <div className="space-y-2">
      <p id={label} className="text-sm font-medium text-foreground">
        Start with
      </p>
      <div role="group" aria-labelledby={label} className="flex flex-wrap gap-2">
        {CLIENT_PRESETS.map((preset) => (
          <PresetButton
            key={preset.label}
            pressed={areas !== null && sameAreas(areas, preset.areas)}
            disabled={!preset.areas.every(canGive)}
            onClick={() => onChoose([...preset.areas])}
          >
            {preset.label}
          </PresetButton>
        ))}
        {children}
      </div>
    </div>
  );
}

function PresetButton({
  pressed,
  ...props
}: { pressed: boolean } & React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn("h-11", pressed && "border-primary bg-primary/10")}
      aria-pressed={pressed}
      {...props}
    />
  );
}

/** Nobody can give out what they don't have, but anything can be left as it was. */
function useCanGive(had: readonly ClientArea[]) {
  const { access, can } = useClientPortal();
  return (area: ClientArea) => access?.isOwner || can(area) || had.includes(area);
}

function AreaChoices({
  areas,
  had,
  only,
  onChange,
}: {
  areas: readonly ClientArea[];
  had: readonly ClientArea[];
  only?: readonly ClientArea[];
  onChange: (areas: ClientArea[]) => void;
}) {
  const canGive = useCanGive(had);
  const id = useId();
  const shown = CLIENT_AREAS.filter(({ key }) => !only || only.includes(key));
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium text-foreground">Can open</legend>
      {shown.map(({ key, label, description }) => (
        <div key={key} className="flex items-start gap-3 border-b border-border py-3 last:border-0">
          <Checkbox
            id={`${id}-${key}`}
            aria-describedby={`${id}-${key}-text`}
            className="mt-0.5 h-5 w-5"
            checked={areas.includes(key)}
            disabled={!canGive(key)}
            onCheckedChange={(on) => onChange(toggleArea(areas, key, on === true))}
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <Label htmlFor={`${id}-${key}`} className="block cursor-pointer text-sm font-semibold">
              {label}
            </Label>
            <p id={`${id}-${key}-text`} className="text-sm text-muted-foreground">
              {description}
            </p>
          </div>
        </div>
      ))}
      <p className="pt-1 text-sm text-muted-foreground">
        {shown.every(({ key }) => canGive(key))
          ? "Everyone can open Support."
          : "You can only give access you have yourself. Everyone can open Support."}
      </p>
    </fieldset>
  );
}

function RemoveDialog({ user, onClose }: { user: ClientPortalUser; onClose: () => void }) {
  const { removePortalUser } = useClientPortal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await removePortalUser(user);
      onClose();
    } catch (problem) {
      setError(problemText(problem, "That could not be done."));
      setBusy(false);
    }
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">
            {user.invited ? `Cancel the invitation to ${user.name}?` : `Remove ${user.name}?`}
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            {user.invited
              ? "The link in their email will stop working. You can invite them again."
              : "They won't be able to open this portal any more. Any other roles they have stay as they are."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Problem text={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove()}>
            {user.invited
              ? busy ? "Cancelling…" : "Cancel invitation"
              : busy ? "Removing…" : "Remove"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Problem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className={cn(portalAlertErrorClass, "text-sm")}>
      {text}
    </p>
  ) : null;
}
