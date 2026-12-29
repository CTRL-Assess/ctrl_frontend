"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BriefCallout, BriefCard, BriefCardTitle, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { headerQuietClass, PageHeader } from "@/components/dashboard/brief/page-header";
import { AccessCodeForm } from "@/components/dashboard/candidate/add-session";
import { SessionView } from "@/components/dashboard/candidate/assessments/session-view";
import { useCandidatePortal } from "@/context/candidate-portal-provider";
import { isActiveStatus, pickPrioritySession } from "@/lib/candidate/portal";

export function CandidateAssessmentsLoadingSkeleton() {
  return <BriefLoading label="Loading your assessments…" />;
}

/**
 * My assessments. One session at a time: the one in the link, or the one that
 * needs them most. With several, the side bar lists the rest.
 */
export function CandidateDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const chosen = searchParams.get("session");
  const { applications, isLoading, isRefreshing, error, refresh } = useCandidatePortal();

  const current = applications.find(({ key }) => key === chosen);
  const fallback = current ? null : pickPrioritySession(applications.filter(({ status }) => isActiveStatus(status))) ?? applications[0] ?? null;
  const shown = current ?? fallback;

  // Keep the session in the address, so a refresh or a shared link opens the same one.
  useEffect(() => {
    if (isLoading || !fallback) return;
    router.replace(`${pathname}?session=${encodeURIComponent(fallback.key)}`, { scroll: false });
  }, [fallback, isLoading, pathname, router]);

  if (error && !applications.length) {
    return (
      <>
        <PageHeader title="My assessments" />
        <BriefCallout
          title="We couldn't load your assessments"
          action={<button type="button" onClick={() => void refresh({ force: true })} disabled={isRefreshing} className={headerQuietClass}>Try again</button>}
        >
          {error}
        </BriefCallout>
      </>
    );
  }

  if (isLoading && !applications.length) return <CandidateAssessmentsLoadingSkeleton />;

  if (!shown) {
    return (
      <>
        <PageHeader title="My assessments" />
        <BriefCard boxed className="max-w-xl" aria-labelledby="add-session">
          <BriefCardTitle id="add-session">Enter your access code</BriefCardTitle>
          <p className="mb-4 mt-1 text-muted-foreground">Your hiring team sent it to you. It adds your session here.</p>
          <AccessCodeForm initialCode={searchParams.get("accessCode") ?? ""} />
        </BriefCard>
      </>
    );
  }

  // Another session starts afresh, so nothing typed or open carries over.
  return <SessionView key={shown.key} application={shown} />;
}
