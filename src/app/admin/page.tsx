"use client";

import { useMemo } from "react";
import { Building2, ClipboardCheck, Clock, History, KeyRound, Users } from "lucide-react";
import { useAdminResource } from "@/lib/admin-resource-cache";
import {
  AdminAlert,
  AdminEmptyState,
  AdminPageHeader,
  AdminPanel,
  AdminSectionHeader,
  AdminStatTile,
} from "@/components/admin/admin-portal-ui";
import { PortalDecisionLedger } from "@/components/dashboard/portal/portal-ui";
import { portalProgressBarClass } from "@/components/dashboard/portal/portal-design-tokens";

type AdminOverviewData = {
  activeClients: number;
  awaitingClientSignups: number;
  pendingUpgrades: number;
  availableClientCodes: number;
  contractsExpiringSoon: number;
  seatUsage: Array<{
    id: string;
    name: string;
    seatsUsed: number;
    seatsAllowed: number;
  }>;
  recentActivity: Array<{
    id: string;
    title: string;
    detail: string;
  }>;
  attentionRequired: Array<{
    id: string;
    title: string;
    detail: string;
  }>;
};

export default function AdminOverview() {
  const { data: overview, loading, error } = useAdminResource<AdminOverviewData>(
    "admin:overview",
    "/api/admin/overview",
    {
      activeClients: 0,
      awaitingClientSignups: 0,
      pendingUpgrades: 0,
      availableClientCodes: 0,
      contractsExpiringSoon: 0,
      seatUsage: [],
      recentActivity: [],
      attentionRequired: [],
    }
  );

  const seatUsage = useMemo(() => overview.seatUsage ?? [], [overview]);

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Overview"
        description="Your clients, how many seats they're using and what needs you."
      />

      {error ? <AdminAlert>{error}</AdminAlert> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatTile
          label="Active clients"
          value={overview.activeClients}
          loading={loading}
          detail="Clients using the platform"
          icon={Building2}
        />
        <AdminStatTile
          label="Upgrades to review"
          value={overview.pendingUpgrades}
          loading={loading}
          detail="Clients waiting for an answer"
          icon={ClipboardCheck}
        />
        <AdminStatTile
          label="Contracts ending soon"
          value={overview.contractsExpiringSoon}
          loading={loading}
          detail="Ending in the next 60 days"
          icon={Clock}
        />
        <AdminStatTile
          label="Unused codes"
          value={overview.availableClientCodes}
          loading={loading}
          detail="Sign-up codes nobody has used"
          icon={KeyRound}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
        <AdminPanel padding={false} className="overflow-hidden lg:col-span-4">
          <div className="border-b border-border/40 px-5 py-4">
            <AdminSectionHeader
              title="Hiring manager seats"
              description="How many seats each client is using."
            />
          </div>
          <div className="space-y-4 px-5 py-5">
            {seatUsage.length ? (
              seatUsage.map((client, index) => {
                const percent = client.seatsAllowed
                  ? Math.min(100, Math.round((client.seatsUsed / client.seatsAllowed) * 100))
                  : 0;
                return (
                  <div key={`${client.id || "seat-client"}-${index}`} className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">{client.name}</span>
                      <span className="font-medium text-muted-foreground">
                        {client.seatsUsed} / {client.seatsAllowed} seats
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={portalProgressBarClass}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <AdminEmptyState
                icon={Users}
                title="No seat usage yet"
                description="You'll see this once clients add hiring managers."
              />
            )}
          </div>
        </AdminPanel>

        <AdminPanel padding={false} className="overflow-hidden lg:col-span-3">
          <div className="border-b border-border/40 px-5 py-4">
            <AdminSectionHeader
              title="Recent clients"
              description="The clients that changed most recently."
            />
          </div>
          <div className="space-y-4 px-5 py-5">
            {overview.recentActivity.length ? (
              overview.recentActivity.map((activity, index) => (
                <div key={`${activity.id || "activity"}-${index}`}>
                  <div className="flex items-center gap-4">
                    <History className="h-[18px] w-[18px] text-muted-foreground" aria-hidden="true" />
                    <div className="flex-1 space-y-1">
                      <p className="text-sm font-semibold leading-none text-foreground">
                        {activity.title}
                      </p>
                      <p className="text-xs text-muted-foreground">{activity.detail}</p>
                    </div>
                  </div>
                  {index < overview.recentActivity.length - 1 ? (
                    <div className="mt-4 border-b border-border/40" />
                  ) : null}
                </div>
              ))
            ) : (
              <AdminEmptyState
                icon={History}
                title="Nothing recent"
                description="You'll see clients here as they use the platform."
              />
            )}
          </div>
        </AdminPanel>
      </div>

      <PortalDecisionLedger
        title="Needs a decision"
        description="Accounts that need someone at CTRL to do something."
        items={overview.attentionRequired.map((item, index) => ({
          id: `${item.id || "attention"}-${index}`,
          title: item.title,
          detail: item.detail,
          href: "/admin/organizations",
        }))}
        emptyTitle="Nothing needs you"
        emptyDescription="Contracts, access and client records are up to date."
      />
    </div>
  );
}
