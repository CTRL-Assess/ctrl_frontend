"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { messageFrom } from "@/lib/interviews/client";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";
import type { CampaignAssessor } from "@/types/hiring-manager.types";
import type { ManagerInterview } from "@/types/interview.types";
import { useInterviewChange } from "./use-interview-change";

/** Puts one of the campaign's assessors on an interview, or takes them off. */
export function ChangeAssessors({
  assignmentId,
  interview,
  onChange,
}: {
  assignmentId: string;
  interview: ManagerInterview;
  onChange: () => void;
}) {
  const [assessors, setAssessors] = useState<CampaignAssessor[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, error, change } = useInterviewChange(assignmentId, onChange);
  const campaignId = interview.campaign.id;

  useEffect(() => {
    let current = true;
    HiringManagerPortalClientService.getCampaignTeam(campaignId)
      .then((team) => current && setAssessors(team.interviews?.assessors ?? []))
      .catch((problem) => current && setLoadError(problem instanceof Error ? problem.message : messageFrom(problem)));
    return () => {
      current = false;
    };
  }, [campaignId]);

  if (loadError) return <p role="alert" className="text-destructive">{loadError}</p>;
  if (!assessors) return <p role="status" className="text-muted-foreground">Loading the campaign&apos;s assessors…</p>;
  // Someone who hasn't accepted their invitation can't be put on one yet.
  const joined = assessors.filter(({ membershipId, status }) => membershipId && status === "active");
  return (
    <div className="space-y-3">
      {error ? <p role="alert" className="text-destructive">{error}</p> : null}
      {joined.length > 0 ? (
        <ul aria-label="The campaign's assessors" className="divide-y divide-border rounded-md border border-border">
          {joined.map(({ membershipId, name, email }) => {
            const on = interview.people.some(({ id, status }) => id === membershipId && (status === "asked" || status === "conducting"));
            const who = name ?? email;
            return (
              <li key={membershipId} className="flex items-center justify-between gap-3 p-3">
                <span className="min-w-0 break-words font-medium">{who}</span>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 shrink-0 sm:h-9"
                  disabled={busy}
                  aria-label={on ? `Take ${who} off` : `Add ${who}`}
                  onClick={() => void change(`/${interview.id}/assessors/${membershipId}`, { method: "PUT", body: { on: !on } })}
                >
                  {on ? "Take off" : "Add"}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted-foreground">Nobody interviews for this campaign yet. Add assessors on the campaign&apos;s page.</p>
      )}
      <p className="text-muted-foreground">They&apos;re emailed. Anyone you add is conducting it, unless they say they can&apos;t. You can have up to three.</p>
    </div>
  );
}
