"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/components/auth/auth-provider";
import { BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { ClientErrorBanner } from "@/components/dashboard/client/client-portal-ui";
import { ClientFrame } from "@/components/dashboard/client/portal/client-frame";
import { Button } from "@/components/ui/button";
import { ClientPortalProvider, useClientPortal } from "@/context/client-portal-provider";
import { OWNER_CHOICES } from "@/lib/client/areas";
import { getActiveClientNavItem } from "@/lib/client-nav";

export function ClientShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ClientPortalProvider>
        <ClientFrame>
          <PageForThisPerson>{children}</PageForThisPerson>
        </ClientFrame>
      </ClientPortalProvider>
    </AuthProvider>
  );
}

/** Holds a page back until we know they can open it, so it never asks for data it can't have. */
function PageForThisPerson({ children }: { children: React.ReactNode }) {
  const { access, accessError, can, loadAccess } = useClientPortal();
  const item = getActiveClientNavItem(usePathname());
  if (!item?.area || can(item.area)) return children;
  if (access?.isOwner && OWNER_CHOICES.includes(item.area)) {
    return (
      <BriefEmpty title="Candidates are hidden" action={<Button asChild className="h-10"><Link href="/client-dashboard">Open Overview</Link></Button>}>
        You can show them again on Overview.
      </BriefEmpty>
    );
  }
  if (access) {
    return (
      <BriefEmpty title={`You don't have access to ${item.label}`}>
        Ask the owner of this account, or anyone with Team access, if you need it.
      </BriefEmpty>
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
    <BriefLoading label="Loading…" rows={5} />
  );
}
