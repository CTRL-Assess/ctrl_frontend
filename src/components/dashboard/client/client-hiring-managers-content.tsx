"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BriefcaseBusiness,
  Mail,
  RefreshCw,
  UserCheck,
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
import {
  ClientErrorBanner,
  ClientPageHeader,
  ClientRefreshButton,
} from "@/components/dashboard/client/client-portal-ui";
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
  portalCardInteractiveClass,
  portalPanelClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import { PortalSidePanel } from "@/components/dashboard/portal/portal-workspace-ui";
import type { SeatSlot } from "@/hooks/use-client-portal";
import { useClientPortal } from "@/context/client-portal-provider";
import type { ClientHiringManagerSeat } from "@/types/client-portal";
import { cn } from "@/lib/utils";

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

  const [selectedSeat, setSelectedSeat] = useState<SeatSlot | null>(null);
  const [releasing, setReleasing] = useState<ClientHiringManagerSeat | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [lastInviteAcceptUrl, setLastInviteAcceptUrl] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [bothRoles, setBothRoles] = useState<{ canAllow: boolean } | null>(null);

  const clearInviteResult = () => {
    setLastInviteAcceptUrl(null);
    setInviteError(null);
    setBothRoles(null);
  };

  const openEmptySeat = (seat: Extract<SeatSlot, { type: "empty" }>) => {
    setInviteEmail(seat.accessCode?.invitedEmail ?? "");
    setSelectedSeat(seat);
    clearInviteResult();
  };

  const othersThan = (manager: ClientHiringManagerSeat) =>
    activeHiringManagers.filter(
      ({ documentId, seatId }) => documentId !== manager.documentId && seatId,
    );

  const handleSendInvite = async (
    seat: Extract<SeatSlot, { type: "empty" }>,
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
        title="Hiring managers"
        description="Seat access and hiring-manager activity for this client account."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {summary ? (
              <Badge variant="outline" className="font-medium">
                {summary.seats.available} open seat{summary.seats.available === 1 ? "" : "s"}
              </Badge>
            ) : null}
            <ClientRefreshButton onClick={() => void loadOverview(true)} loading={loading} />
          </div>
        }
        notice={error ? <ClientErrorBanner message={error} /> : null}
      />

      <PortalPanel>
        <div className="space-y-6 p-6">
          <PortalSectionHeader
            eyebrow="Seat matrix"
            title="Active seats"
            description="Occupied seats show hiring-manager workspaces. Empty seats send an email invitation with a copyable accept link."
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
                  onOpenOccupied={() => setSelectedSeat(seat)}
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
                eyebrow="History"
                title="Previous seat occupants"
                description="Retained for historical campaigns and candidate records only."
                action={
                  <Badge variant="outline" className="rounded-lg border-border bg-card text-muted-foreground">
                    {previousHiringManagers.length} previous
                  </Badge>
                }
                className="mb-4"
              />
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {previousHiringManagers.map((manager) => (
                  <button
                    key={manager.documentId}
                    type="button"
                    onClick={() =>
                      setSelectedSeat({
                        type: "occupied",
                        label: manager.seatLabel ?? "Previous",
                        seatNumber: manager.seatNumber ?? 0,
                        manager,
                      })
                    }
                    className={cn(portalCardInteractiveClass, "p-4 text-left")}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-foreground">{manager.name}</p>
                        <p className="break-all text-[0.8125rem] leading-relaxed text-muted-foreground">{manager.email}</p>
                      </div>
                      <Badge variant="outline" className="rounded-md border-border text-muted-foreground">
                        Previous
                      </Badge>
                    </div>
                    {manager.campaigns.length > 0 ? (
                      <p className="mt-3 text-sm font-medium text-foreground">
                        Needs someone to take over
                      </p>
                    ) : null}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <MiniPanel label="Campaigns" value={manager.campaigns.length} icon={BriefcaseBusiness} />
                      <MiniPanel label="Candidates" value={manager.candidatesOnboarded} icon={UserCheck} />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </PortalPanel>

      <PortalSidePanel
        open={Boolean(selectedSeat)}
        onOpenChange={(open) => !open && setSelectedSeat(null)}
        eyebrow={selectedSeat?.type === "empty" ? "Seat invite" : "Hiring manager"}
        title={
          selectedSeat?.type === "empty"
            ? `Invite to ${selectedSeat.label}`
            : selectedSeat?.manager.name ?? "Hiring manager"
        }
        description={
          selectedSeat?.type === "empty"
            ? "They get an email with a link to join. You can also copy the link and send it yourself."
            : selectedSeat?.manager.email
        }
        icon={selectedSeat?.type === "empty" ? UserPlus : BriefcaseBusiness}
        width="md"
      >
          {selectedSeat?.type === "empty" && (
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
                    <div
                      role="alert"
                      className="space-y-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-foreground"
                    >
                      <p className="break-words">
                        <strong className="font-semibold">
                          {inviteEmail.trim()} already sees final candidates.
                        </strong>{" "}
                        {bothRoles.canAllow
                          ? "Hiring managers don't usually see them too, because that person would decide on candidates they put forward. You can allow it, and it will show on their record."
                          : "Only the owner of this client account can also make them a hiring manager. Nothing was sent."}
                      </p>
                      {bothRoles.canAllow ? (
                        <Button
                          type="button"
                          variant="outline"
                          className="h-auto min-h-11 w-full whitespace-normal rounded-md"
                          onClick={() => void handleSendInvite(selectedSeat, true)}
                          disabled={inviteBusy === selectedSeat.label}
                        >
                          Allow both and send invite
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                  {selectedSeat.accessCode?.invitedEmail ? (
                    <p className="text-xs text-muted-foreground">
                      Pending invite: {selectedSeat.accessCode.invitedEmail}
                    </p>
                  ) : null}
                  {lastInviteAcceptUrl ? (
                    <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Invite accept link
                      </p>
                      <p className="break-all font-mono text-xs text-foreground">
                        {lastInviteAcceptUrl}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-md"
                        onClick={() => {
                          void navigator.clipboard.writeText(lastInviteAcceptUrl);
                        }}
                      >
                        Copy invite link
                      </Button>
                      <p className="text-[11px] text-muted-foreground">
                        Share this link if the invitation email is delayed. It opens the accept
                        page with the invite token and email prefilled. Tokens are one-shot —
                        copy the link now; it cannot be revealed later.
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
          )}
          {selectedSeat?.type === "occupied" && (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Campaigns
                    </p>
                    <p className="mt-1 font-display text-3xl font-semibold text-foreground">
                      {selectedSeat.manager.campaigns.length}
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Onboarded
                    </p>
                    <p className="mt-1 font-display text-3xl font-semibold text-foreground">
                      {selectedSeat.manager.candidatesOnboarded}
                    </p>
                  </div>
                </div>
                {selectedSeat.manager.status === "previous" &&
                selectedSeat.manager.campaigns.length > 0 ? (
                  <MoveCampaigns
                    from={selectedSeat.manager}
                    others={othersThan(selectedSeat.manager)}
                    onMove={async (newOwner) => {
                      await moveCampaigns(selectedSeat.manager, newOwner);
                      setSelectedSeat(null);
                    }}
                  />
                ) : null}
                <div className="max-h-[300px] space-y-3 overflow-y-auto pr-1">
                  {selectedSeat.manager.campaigns.length === 0 && (
                    <p className="py-4 text-center text-sm text-muted-foreground">
                      No campaigns are attached to this hiring manager.
                    </p>
                  )}
                  {selectedSeat.manager.campaigns.map((campaign) => (
                    <div
                      key={campaign.documentId}
                      className={cn(portalPanelClass, "space-y-3 p-4")}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-foreground">{campaign.name}</p>
                          <p className="break-words text-[0.8125rem] leading-relaxed text-muted-foreground">{campaign.jobRole}</p>
                        </div>
                        <BriefcaseBusiness className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="outline" className="rounded-md px-2 py-0.5 text-xs">
                          {campaign.campaignStatus}
                        </Badge>
                        <Badge variant="secondary" className="rounded-md px-2 py-0.5 text-xs">
                          {campaign.candidatesOnboarded} candidates
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
                {selectedSeat.manager.status !== "previous" && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-md border-warning/20 text-warning hover:!border-warning/50 hover:!bg-warning/10 hover:!text-warning"
                    onClick={() => setReleasing(selectedSeat.manager)}
                    disabled={releasingManagerId === selectedSeat.manager.documentId}
                  >
                    {releasingManagerId === selectedSeat.manager.documentId ? (
                      <RefreshCw className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    ) : (
                      <XCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                    )}
                    {releasingManagerId === selectedSeat.manager.documentId
                      ? "Releasing seat…"
                      : "Release seat"}
                  </Button>
                )}
              </div>
          )}
      </PortalSidePanel>

      {releasing ? (
        <ReleaseSeatDialog
          manager={releasing}
          others={othersThan(releasing)}
          onRelease={async (newOwner) => {
            await releaseHiringManager(releasing, newOwner);
            setSelectedSeat(null);
          }}
          onClose={() => setReleasing(null)}
        />
      ) : null}
    </div>
  );
}

function SeatCard({
  seat,
  releasingManagerId,
  onOpenOccupied,
  onOpenEmpty,
  onRelease,
}: {
  seat: SeatSlot;
  releasingManagerId: string | null;
  onOpenOccupied: () => void;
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

          <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
            <div className="rounded-md border border-border bg-muted/20 p-2 text-center">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                Campaigns
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                {seat.manager.campaigns.length}
              </p>
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-2 text-center">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                Onboarded
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                {seat.manager.candidatesOnboarded}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full rounded-md text-xs font-semibold"
              onClick={onOpenOccupied}
            >
              View workspaces
            </Button>
            {seat.manager.status !== "previous" && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-md border border-transparent px-2 text-destructive hover:border-destructive/20 hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onRelease(seat.manager)}
                disabled={releasingManagerId === seat.manager.documentId}
                aria-label="Release seat"
                title="Release seat"
              >
                {releasingManagerId === seat.manager.documentId ? (
                  <RefreshCw className="h-4 w-4 motion-safe:animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
              </Button>
            )}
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

function MiniPanel({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-xl border border-border bg-card/60 p-3 shadow-inner">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
      </div>
      <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}
