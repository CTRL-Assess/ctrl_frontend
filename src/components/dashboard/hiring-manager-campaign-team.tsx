"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { CampaignAssessors } from "@/components/dashboard/hiring-manager-campaign-assessors";
import { CampaignInterviewQuestions } from "@/components/dashboard/interviews/campaign-interview-questions";
import { CampaignInterviewSettings } from "@/components/dashboard/interviews/campaign-interview-settings";
import { CampaignInterviewTimes } from "@/components/dashboard/interviews/campaign-interview-times";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SetupSection } from "@/components/dashboard/brief/setup-menu";
import { HmErrorBanner } from "@/components/dashboard/hiring-manager-portal-ui";
import {
  portalInputClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import { PortalPanel, PortalSectionHeader } from "@/components/dashboard/portal/portal-ui";
import { cn } from "@/lib/utils";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";
import type {
  HiringManagerCampaignTeam,
  HiringManagerCampaignTeamMember,
} from "@/types/hiring-manager.types";

/** Who runs this campaign, which only its owner can change, and who interviews for it. */
export function HiringManagerCampaignTeamPanel({
  campaignId,
  readOnly = false,
}: {
  campaignId: string;
  /** The campaign has been deleted, so its people can't change. */
  readOnly?: boolean;
}) {
  const [team, setTeam] = useState<HiringManagerCampaignTeam | null>(null);
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timesChanged, setTimesChanged] = useState(0);

  const load = useCallback(async () => {
    try {
      setTeam(await HiringManagerPortalClientService.getCampaignTeam(campaignId));
      setError(null);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "We couldn't load this campaign's hiring managers.",
      );
    }
  }, [campaignId]);

  useEffect(() => {
    void load();
  }, [load]);

  const change = async (action: "add" | "remove", membershipId: string) => {
    setBusy(membershipId);
    setError(null);
    try {
      await HiringManagerPortalClientService.changeCampaignHelper(
        campaignId,
        membershipId,
        action,
      );
      setChosen("");
      await load();
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "We couldn't change the helpers.",
      );
    } finally {
      setBusy(null);
    }
  };

  const canChoose = team?.access === "owner" && !readOnly;

  return (
    <>
      <SetupSection id="hiring-managers">
      <PortalPanel padding={false} className="overflow-hidden rounded-xl">
        <div className="px-4 pt-5 sm:px-5">
          <PortalSectionHeader
            title="Hiring managers"
            description="Helpers can do everything except delete the campaign or choose helpers. Other hiring managers can't see it."
          />
        </div>
        <div className="space-y-5 px-4 pb-5 pt-4 sm:px-5">
          {error ? (
            <div role="alert">
              <HmErrorBanner>{error}</HmErrorBanner>
            </div>
          ) : null}
          {team ? (
            <>
              <ul className="divide-y divide-border" aria-label="Hiring managers on this campaign">
                {team.owner ? (
                  <Person person={team.owner} part="Owner" />
                ) : (
                  <li className="py-3 text-sm text-muted-foreground">
                    The owner has left. Whoever manages your organisation&apos;s team can move
                    this campaign to someone else.
                  </li>
                )}
                {team.helpers.map((helper) => (
                  <Person key={helper.membershipId} person={helper} part="Helper">
                    {canChoose ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 shrink-0 sm:h-9"
                        disabled={busy !== null}
                        onClick={() => void change("remove", helper.membershipId)}
                        aria-label={`Remove ${helper.name}`}
                      >
                        {busy === helper.membershipId ? "Removing…" : "Remove"}
                      </Button>
                    ) : null}
                  </Person>
                ))}
              </ul>
              {canChoose && team.available.length > 0 ? (
                <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center">
                  <Select value={chosen} onValueChange={setChosen} disabled={busy !== null}>
                    <SelectTrigger
                      aria-label="Hiring manager to add"
                      className={cn(portalInputClass, "h-11 text-foreground sm:max-w-sm")}
                    >
                      <SelectValue placeholder="Choose a hiring manager" />
                    </SelectTrigger>
                    <SelectContent>
                      {team.available.map(({ membershipId, name, email }) => (
                        <SelectItem key={membershipId} value={membershipId}>
                          {name} ({email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 shrink-0"
                    disabled={!chosen || busy !== null}
                    onClick={() => void change("add", chosen)}
                  >
                    <UserPlus className="mr-2 h-4 w-4" aria-hidden="true" />
                    {chosen && busy === chosen ? "Adding…" : "Add helper"}
                  </Button>
                </div>
              ) : null}
              {canChoose && team.available.length === 0 ? (
                <p className="border-t border-border pt-4 text-sm text-muted-foreground">
                  {team.helpers.length > 0
                    ? "All of your organisation's hiring managers are helping."
                    : "Your organisation has no other hiring managers to ask."}
                </p>
              ) : null}
            </>
          ) : error ? (
            <Button type="button" variant="outline" className="h-11" onClick={() => void load()}>
              Try again
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Loading hiring managers…</p>
          )}
        </div>
      </PortalPanel>
      </SetupSection>
      {team?.interviews ? (
        <>
          <SetupSection id="assessors"><CampaignAssessors
            campaignId={campaignId}
            interviews={team.interviews}
            readOnly={readOnly}
            onChange={load}
          /></SetupSection>
          {readOnly ? null : (
            <>
              <SetupSection id="questions"><CampaignInterviewQuestions campaignId={campaignId} /></SetupSection>
              <SetupSection id="length"><CampaignInterviewSettings campaignId={campaignId} timesChanged={timesChanged} /></SetupSection>
              <SetupSection id="times"><CampaignInterviewTimes
                // Someone added or removed changes who can be chosen.
                key={team.interviews.assessors.map(({ id }) => id).join()}
                campaignId={campaignId}
                onChange={() => setTimesChanged((count) => count + 1)}
              /></SetupSection>
            </>
          )}
        </>
      ) : null}
    </>
  );
}

function Person({
  person,
  part,
  children,
}: {
  person: HiringManagerCampaignTeamMember;
  part: "Owner" | "Helper";
  children?: React.ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold text-foreground">
          {person.name}
          <span className="ml-2 font-normal text-muted-foreground">{part}</span>
        </p>
        <p className="break-all text-sm text-muted-foreground">{person.email}</p>
      </div>
      {children}
    </li>
  );
}
