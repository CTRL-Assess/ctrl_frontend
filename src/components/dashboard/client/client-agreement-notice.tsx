"use client";

import Link from "next/link";
import { BriefCallout } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass } from "@/components/dashboard/brief/page-header";
import { useClientPortal } from "@/context/client-portal-provider";
import { AGREEMENT_REASONS, type AgreementReason } from "@/lib/agreement";

/** Sends whoever can accept the agreement to it, and tells everyone else who can. */
export function ClientAgreementNotice({ why }: { why: AgreementReason }) {
  const { can } = useClientPortal();
  return (
    <BriefCallout
      title={`${AGREEMENT_REASONS[why]}${can("agreement") ? "" : " Someone with Agreement access needs to do this."}`}
      action={can("agreement") ? <Link className={headerMainClass} href="/client-dashboard/agreement">Read the agreement</Link> : null}
    />
  );
}
