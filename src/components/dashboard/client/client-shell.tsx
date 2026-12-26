"use client";

import { usePathname } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { ClientErrorBanner } from "@/components/dashboard/client/client-portal-ui";
import { PortalShell } from "@/components/dashboard/portal/portal-shell";
import { PortalEmptyState } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { ClientPortalProvider, useClientPortal } from "@/context/client-portal-provider";
import {
  clientNavGroups,
  getActiveClientNavItem,
  getClientBreadcrumbs,
} from "@/lib/client-nav";

export function ClientShell({ children }: { children: React.ReactNode }) {
  return (
    <ClientPortalProvider>
      <ShellForThisPerson>{children}</ShellForThisPerson>
    </ClientPortalProvider>
  );
}

function ShellForThisPerson({ children }: { children: React.ReactNode }) {
  const { access } = useClientPortal();
  return (
    <PortalShell
      brandSubtitle="Client portal"
      homeHref="/client-dashboard"
      navGroups={clientNavGroups(access?.areas ?? [])}
      getBreadcrumbs={getClientBreadcrumbs}
      getActiveLabel={(pathname) => getActiveClientNavItem(pathname)?.label ?? "Client"}
      accessibilityDescription="Change how the client portal looks."
      maxWidthClass="max-w-[1600px]"
    >
      <PageForThisPerson>{children}</PageForThisPerson>
    </PortalShell>
  );
}

/** Holds a page back until we know they can open it, so it never asks for data it can't have. */
function PageForThisPerson({ children }: { children: React.ReactNode }) {
  const { access, accessError, can, loadAccess } = useClientPortal();
  const item = getActiveClientNavItem(usePathname());
  if (!item?.area || can(item.area)) return children;
  if (access) {
    return (
      <PortalEmptyState
        icon={LockKeyhole}
        title={`You don't have access to ${item.label}`}
        description="Ask the owner of this account, or anyone with Team access, if you need it."
      />
    );
  }
  return accessError ? (
    <div role="alert">
      <ClientErrorBanner>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p>{accessError}</p>
          <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => void loadAccess(true)}>
            Try again
          </Button>
        </div>
      </ClientErrorBanner>
    </div>
  ) : (
    <p role="status" className="text-sm text-muted-foreground">
      Loading…
    </p>
  );
}
