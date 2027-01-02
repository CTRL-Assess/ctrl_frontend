"use client";

import { useId, useState } from "react";
import { UserPlus } from "lucide-react";
import { InviteLink } from "@/components/dashboard/client/client-invite-parts";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import {
  portalInputClass,
  portalPanelBorderClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import { PortalPanel, PortalSectionHeader } from "@/components/dashboard/portal/portal-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { pickUpNewRole } from "@/lib/auth/my-roles";
import { cn } from "@/lib/utils";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";
import type { AddedCampaignAssessor, CampaignInterviews } from "@/types/hiring-manager.types";

const STATUS_LABELS = { active: null, invited: "Invited", expired: "Invitation expired" };

/** What happened, for everything but a new invitation, which shows its link. */
function addedText(email: string, { changed, outcome }: AddedCampaignAssessor) {
  if (!changed) return `${email} is already on this campaign.`;
  return outcome === "added"
    ? `${email} can see this campaign now. We don't email them about it, so let them know.`
    : `${email} hasn't accepted their invitation yet. It now covers this campaign too.`;
}

/** Who interviews this campaign's candidates. Its owner and helpers choose them. */
export function CampaignAssessors({
  campaignId,
  interviews: { assessors, available },
  readOnly,
  onChange,
}: {
  campaignId: string;
  interviews: CampaignInterviews;
  /** The campaign has been deleted, so its assessors can't change. */
  readOnly: boolean;
  /** Loads the campaign's people again. */
  onChange: () => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<(AddedCampaignAssessor & { email: string }) | null>(null);
  const [addedMe, setAddedMe] = useState(false);
  const id = useId();

  const change = async (what: string, work: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    setAdded(null);
    setAddedMe(false);
    try {
      await work();
      await onChange();
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "We couldn't change the assessors.",
      );
    } finally {
      setBusy(null);
    }
  };
  const add = (to: string) =>
    change(to, async () => {
      const result = await HiringManagerPortalClientService.addCampaignAssessor(campaignId, { email: to });
      setAdded({ ...result, email: to });
      setEmail("");
    });
  const myEmail = useAuth().user?.email?.toLowerCase();
  const canAddMe = Boolean(myEmail) && !assessors.some((one) => one.email === myEmail && one.status === "active");
  const addMe = () =>
    change("me", async () => {
      await HiringManagerPortalClientService.addCampaignAssessor(campaignId, { self: true });
      await pickUpNewRole();
      setAddedMe(true);
    });

  return (
    <PortalPanel padding={false} className="overflow-hidden rounded-xl">
      <div className="px-4 pt-5 sm:px-5">
        <PortalSectionHeader
          title="Assessors"
          description="They interview this campaign's candidates, and don't take a seat."
        />
      </div>
      <div className="space-y-5 px-4 pb-5 pt-4 sm:px-5">
        {error ? (
          <div role="alert">
            <HmErrorBanner>{error}</HmErrorBanner>
          </div>
        ) : null}
        {assessors.length > 0 ? (
          <ul className="divide-y divide-border" aria-label="Assessors on this campaign">
            {assessors.map((assessor) => {
              const who = assessor.name ?? assessor.email;
              const status = STATUS_LABELS[assessor.status];
              return (
                <li
                  key={assessor.id}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 break-all text-sm font-semibold text-foreground">
                      {who}
                      {status ? <Badge variant="outline">{status}</Badge> : null}
                    </div>
                    {assessor.name ? (
                      <p className="break-all text-sm text-muted-foreground">{assessor.email}</p>
                    ) : null}
                  </div>
                  {readOnly ? null : (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {assessor.status === "expired" ? (
                        <Button
                          type="button"
                          variant="outline"
                          className="h-11 sm:h-9"
                          disabled={busy !== null}
                          onClick={() => void add(assessor.email)}
                          aria-label={`Invite ${who} again`}
                        >
                          {busy === assessor.email ? "Sending…" : "Invite again"}
                        </Button>
                      ) : null}
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-11 sm:h-9"
                            disabled={busy !== null}
                            aria-label={`Remove ${who}`}
                          >
                            {busy === assessor.id ? "Removing…" : "Remove"}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle className="break-words">Remove {who} from this campaign?</AlertDialogTitle>
                            <AlertDialogDescription className="leading-6">
                              {assessor.status === "active"
                                ? "They'll come off any of its interviews that haven't started, and we'll email them about each one. Adding them again won't put them back on those interviews."
                                : "They haven't joined yet, and won't be able to interview for this campaign if they do."}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Keep them</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() =>
                                void change(assessor.id, () =>
                                  HiringManagerPortalClientService.removeCampaignAssessor(campaignId, assessor.id),
                                )
                              }
                            >
                              Remove
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nobody interviews for this campaign yet.</p>
        )}
        {readOnly ? null : (
          <form
            className={cn("space-y-2 border-t pt-4", portalPanelBorderClass)}
            onSubmit={(event) => {
              event.preventDefault();
              void add(email.trim().toLowerCase());
            }}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="ctrl-field space-y-2 sm:w-full sm:max-w-sm">
              <Label htmlFor={`${id}-email`}>Email address</Label>
              <Input
                id={`${id}-email`}
                placeholder=" "
                type="email"
                required
                autoComplete="off"
                list={`${id}-known`}
                aria-describedby={`${id}-help`}
                className={cn(portalInputClass, "h-11 text-foreground")}
                value={email}
                disabled={busy !== null}
                onChange={(event) => setEmail(event.target.value)}
              />
              </div>
              <datalist id={`${id}-known`}>
                {available.map((person) => (
                  <option key={person.email} value={person.email}>
                    {person.name}
                  </option>
                ))}
              </datalist>
              <Button
                type="submit"
                variant="outline"
                className="h-11 shrink-0"
                disabled={busy !== null || !email.trim()}
              >
                <UserPlus className="mr-2 h-4 w-4" aria-hidden="true" />
                Add assessor
              </Button>
              {canAddMe ? (
                <Button type="button" variant="outline" className="h-11 shrink-0" disabled={busy !== null} onClick={() => void addMe()}>
                  {busy === "me" ? "Adding…" : "Add yourself"}
                </Button>
              ) : null}
            </div>
            <p id={`${id}-help`} className="text-sm text-muted-foreground">
              Choose anyone from your organisation, or type a new address. If they aren&apos;t an assessor yet, we&apos;ll email them a link to join.
            </p>
          </form>
        )}
        {addedMe ? (
          <p role="status" className="text-sm text-foreground">
            You&apos;re an assessor on this campaign now. Open Interviews in the menu to see yours and say when you&apos;re free.
          </p>
        ) : null}
        {added?.inviteAcceptUrl ? (
          <InviteLink url={added.inviteAcceptUrl} />
        ) : added ? (
          <p role="status" className="break-words text-sm text-foreground">
            {addedText(added.email, added)}
          </p>
        ) : null}
      </div>
    </PortalPanel>
  );
}
