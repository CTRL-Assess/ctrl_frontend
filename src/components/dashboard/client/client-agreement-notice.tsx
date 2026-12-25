"use client";

import Link from "next/link";
import { ClientErrorBanner } from "@/components/dashboard/client/client-portal-ui";
import { Button } from "@/components/ui/button";
import { useClientPortal } from "@/context/client-portal-provider";
import { AGREEMENT_REASONS, type AgreementReason } from "@/lib/agreement";

/** Sends whoever can accept the agreement to it, and tells everyone else who can. */
export function ClientAgreementNotice({ why }: { why: AgreementReason }) {
  const { can } = useClientPortal();
  return (
    <ClientErrorBanner tone="warning">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p>
          {AGREEMENT_REASONS[why]}
          {can("agreement") ? null : " Someone with Agreement access needs to do this."}
        </p>
        {can("agreement") ? (
          <Button
            asChild
            size="sm"
            className="shrink-0 border-warning/40 bg-warning text-warning-foreground hover:bg-warning/90"
          >
            <Link href="/client-dashboard/agreement">Read the agreement</Link>
          </Button>
        ) : null}
      </div>
    </ClientErrorBanner>
  );
}
