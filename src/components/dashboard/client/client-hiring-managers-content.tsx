"use client";

import { useState } from "react";
import {
  Mail,
  RefreshCw,
  Users,
  UserPlus,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MoveCampaigns,
  ReleaseSeatDialog,
} from "@/components/dashboard/client/client-campaign-handover";
import { ClientAssessors } from "@/components/dashboard/client/client-assessors";
import { BothRolesAlert, InviteLink } from "@/components/dashboard/client/client-invite-parts";
import {
  ClientErrorBanner,
  ClientPageHeader,
  ClientRefreshButton,
} from "@/components/dashboard/client/client-portal-ui";
import { ClientPortalUsers } from "@/components/dashboard/client/client-portal-users";
import {
  PortalEmptyState,
  PortalPanel,
  PortalSectionHeader,
} from "@/components/dashboard/portal/portal-ui";
import {
  PortalSkeletonRegion,
  SeatCardSkeleton,
} from "@/components/dashboard/portal/portal-skeletons";
import {
  portalBadgeClass,
  portalCardClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import { PortalSidePanel } from "@/components/dashboard/portal/portal-workspace-ui";
import type { BothRolesQuestion, SeatSlot } from "@/hooks/use-client-portal";
import { useClientPortal } from "@/context/client-portal-provider";
import type { ClientHiringManagerSeat } from "@/types/client-portal";
import { cn } from "@/lib/utils";

type EmptySeat = Extract<SeatSlot, { type: "empty" }>;

const openCampaigns = ({ openCampaigns: count }: ClientHiringManagerSeat) =>
  `${count} open campaign${count === 1 ? "" : "s"}`;

/** The Team page: who can open this portal, who has a seat, and who interviews. */
export function ClientHiringManagersContent() {
  const {
    summary,
    seatSlots,
    activeHiringManagers,
    previousHiringManagers,
    loading,
    error,
    inviteBusy,
    releasingManagerId,
    loadOverview,
    sendSeatInvite,
    releaseHiringManager,
    moveCampaigns,
  } = useClientPortal();
  // Placeholders only before the first response; refreshes keep the seats.
  const isFirstLoad = loading && !summary;

  const [selectedSeat, setSelectedSeat] = useState<EmptySeat | null>(null);
  const [releasing, setReleasing] = useState<ClientHiringManagerSeat | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [lastInviteAcceptUrl, setLastInviteAcceptUrl] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [bothRoles, setBothRoles] = useState<BothRolesQuestion | null>(null);

  const clearInviteResult = () => {
    setLastInviteAcceptUrl(null);
    setInviteError(null);
    setBothRoles(null);
  };

  const openEmptySeat = (seat: EmptySeat) => {
    setInviteEmail(seat.accessCode?.invitedEmail ?? "");
    setSelectedSeat(seat);
    clearInviteResult();
  };

  const othersThan = (manager: ClientHiringManagerSeat) =>
    activeHiringManagers.filter(
      ({ documentId, seatId }) => documentId !== manager.documentId && seatId,
    );

  const handleSendInvite = async (
    seat: EmptySeat,
    allowBothRoles = false,
  ) => {
    const email = inviteEmail.trim();
    if (!email) return;

    clearInviteResult();
    try {
      const result = await sendSeatInvite(
        seat.label,
        email,
        seat.accessCode?.status === "reserved"
          ? seat.accessCode.documentId
          : undefined,
        allowBothRoles,
      );
      if (result.bothRoles) setBothRoles(result.bothRoles);
      else setLastInviteAcceptUrl(result.inviteAcceptUrl);
    } catch (problem) {
      setInviteError(
        problem instanceof Error ? problem.message : "Invite could not be sent",
      );
    }
  };

  return (
    <div className="relative mx-auto max-w-7xl space-y-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <ClientPageHeader
        title="Team"
        description="Everyone at your organisation who uses CTRL."
        action={<ClientRefreshButton onClick={() => void loadOverview(true)} loading={loading} />}
        notice={error ? <ClientErrorBanner message={error} /> : null}
      />

      {isFirstLoad ? null : <ClientPortalUsers />}

      <PortalPanel>
        <div className="space-y-6 p-6">
          <PortalSectionHeader
            title="Hiring managers"
            description="They run campaigns in their own portal. Each one takes a seat."
            action={
              summary?.seats ? (
                <Badge variant="outline" className="font-medium">
                  {summary.seats.available} open seat{summary.seats.available === 1 ? "" : "s"}
                </Badge>
              ) : null
            }
          />

          {isFirstLoad && (
            <PortalSkeletonRegion
              label="Loading hiring-manager seats…"
              className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
            >
              <SeatCardSkeleton />
              <SeatCardSkeleton />
              <SeatCardSkeleton />
            </PortalSkeletonRegion>
          )}

          {!isFirstLoad && seatSlots.length === 0 && (
            <PortalEmptyState
              icon={Users}
              title="No seats configured"
              description="No hiring-manager seats are available on this contract."
            />
          )}

          {!isFirstLoad && seatSlots.length > 0 && (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {seatSlots.map((seat) => (
                <SeatCard
                  key={seat.label}
                  seat={seat}
                  releasingManagerId={releasingManagerId}
                  onOpenEmpty={() => {
                    if (seat.type === "empty") openEmptySeat(seat);
                  }}
                  onRelease={setReleasing}
                />
              ))}
            </div>
          )}

          {!isFirstLoad && previousHiringManagers.length > 0 && (
            <div className="border-t border-border/50 pt-6">
              <PortalSectionHeader
                title="Previous hiring managers"
                action={
                  <Badge variant="outline" className="rounded-lg border-border bg-card text-muted-foreground">
                    {previousHiringManagers.length} previous
                  </Badge>
                }
                className="mb-4"
              />
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {previousHiringManagers.map((manager) => (
                  <div key={manager.documentId} className={cn(portalCardClass, "space-y-3 p-4")}>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-foreground">{manager.name}</p>
                      <p className="break-all text-[0.8125rem] leading-relaxed text-muted-foreground">{manager.email}</p>
                    </div>
                    {manager.openCampaigns > 0 ? (
                      <MoveCampaigns
                        from={manager}
                        others={othersThan(manager)}
                        onMove={(newOwner) => moveCampaigns(manager, newOwner)}
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </PortalPanel>

      <ClientAssessors />

      <PortalSidePanel
        open={Boolean(selectedSeat)}
        onOpenChange={(open) => !open && setSelectedSeat(null)}
        eyebrow="Seat invite"
        title={`Invite to ${selectedSeat?.label ?? "a seat"}`}
        description="They get an email with a link to join. You can also copy the link and send it yourself."
        icon={UserPlus}
        width="md"
      >
          {selectedSeat && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="hm-invite-email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Hiring manager email
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="hm-invite-email"
                      type="email"
                      placeholder="name@company.com"
                      value={inviteEmail}
                      onChange={(event) => {
                        setInviteEmail(event.target.value);
                        // The answer was about the address they've just changed.
                        clearInviteResult();
                      }}
                      className="rounded-md"
                    />
                    <Button
                      type="button"
                      className="shrink-0 gap-2 rounded-md"
                      onClick={() => void handleSendInvite(selectedSeat)}
                      disabled={!inviteEmail.trim() || inviteBusy === selectedSeat.label}
                    >
                      <Mail className={cn("h-4 w-4", inviteBusy === selectedSeat.label && "motion-safe:animate-pulse")} aria-hidden="true" />
                      {inviteBusy === selectedSeat.label ? "Sending…" : "Send invite"}
                    </Button>
                  </div>
                  {inviteError ? (
                    <p role="alert" className="text-sm text-destructive">
                      {inviteError}
                    </p>
                  ) : null}
                  {bothRoles ? (
                    <BothRolesAlert
                      title={`${inviteEmail.trim()} already sees final candidates.`}
                      allowText="Hiring managers don't usually see them too, because that person would decide on candidates they put forward. You can allow it, and it will show on their record."
                      refuseText="Only the owner of this client account can also make them a hiring manager. Nothing was sent."
                      action="Allow both and send invite"
                      canAllow={bothRoles.canAllow}
                      busy={inviteBusy === selectedSeat.label}
                      onAllow={() => void handleSendInvite(selectedSeat, true)}
                    />
                  ) : null}
                  {selectedSeat.accessCode?.invitedEmail ? (
                    <p className="text-xs text-muted-foreground">
                      Pending invite: {selectedSeat.accessCode.invitedEmail}
                    </p>
                  ) : null}
                  {lastInviteAcceptUrl ? <InviteLink url={lastInviteAcceptUrl} /> : null}
                </div>
              </div>
          )}
      </PortalSidePanel>

      {releasing ? (
        <ReleaseSeatDialog
          manager={releasing}
          others={othersThan(releasing)}
          onRelease={(newOwner) => releaseHiringManager(releasing, newOwner)}
          onClose={() => setReleasing(null)}
        />
      ) : null}
    </div>
  );
}

function SeatCard({
  seat,
  releasingManagerId,
  onOpenEmpty,
  onRelease,
}: {
  seat: SeatSlot;
  releasingManagerId: string | null;
  onOpenEmpty: () => void;
  onRelease: (manager: ClientHiringManagerSeat) => void;
}) {
  return (
    <div
      className={cn(
        "relative flex min-h-[200px] flex-col justify-between overflow-hidden p-5 transition-colors duration-150",
        seat.type === "occupied"
          ? portalCardClass
          : "rounded-lg border-2 border-dashed border-border bg-transparent shadow-none"
      )}
    >
      {seat.type === "occupied" ? (
        <div className="flex h-full flex-col justify-between space-y-4">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-primary/10 text-xs font-bold text-foreground">
                {seat.manager.name
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <h3 className="break-words text-sm font-semibold leading-snug text-foreground">
                  {seat.manager.name}
                </h3>
                <p className="break-all text-[0.8125rem] leading-relaxed text-muted-foreground">{seat.manager.email}</p>
              </div>
            </div>
            <Badge className="shrink-0 rounded-lg border-primary/15 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
              {seat.label}
            </Badge>
          </div>

          <div className="space-y-3 border-t border-border pt-3">
            <p className="text-sm text-muted-foreground">{openCampaigns(seat.manager)}</p>
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full rounded-md sm:h-9"
              onClick={() => onRelease(seat.manager)}
              disabled={releasingManagerId === seat.manager.documentId}
              aria-label={`Release seat for ${seat.manager.name}`}
            >
              {releasingManagerId === seat.manager.documentId ? (
                <RefreshCw className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <XCircle className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              Release seat
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex h-full flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Open seat
            </span>
            <Badge className="rounded-lg border-border bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              {seat.label}
            </Badge>
          </div>

          {seat.accessCode?.invitedEmail ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className={cn("flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest", portalBadgeClass)}>
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  Invite pending
                </span>
              </div>
              <p className="break-all text-sm font-medium text-foreground">
                {seat.accessCode.invitedEmail}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="w-full rounded-xl text-xs font-semibold"
                onClick={onOpenEmpty}
              >
                Resend or copy link
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-2 text-center">
              <UserPlus className="mb-2.5 h-7 w-7 text-muted-foreground" />
              <p className="text-xs font-semibold text-foreground">Available seat</p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                Invite a hiring manager by email.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 w-full rounded-xl text-xs font-semibold hover:border-primary/50"
                onClick={onOpenEmpty}
              >
                Invite hiring manager
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
