"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

/** The panels on a campaign's page that get it ready for interviews. */
type Panel = "interview-times" | "interview-questions";

export function CampaignInterviewLink({ campaignId, to, children }: { campaignId: string; to: Panel; children: ReactNode }) {
  return (
    <Link href={`/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignId)}#${to}`} className="underline underline-offset-2">
      {children}
    </Link>
  );
}

/** Scrolls to a panel someone followed a link to. It isn't there until it loads. */
export function useScrollHere(panel: Panel, loaded: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (loaded && window.location.hash === `#${panel}`) ref.current?.scrollIntoView();
  }, [panel, loaded]);
  return ref;
}
