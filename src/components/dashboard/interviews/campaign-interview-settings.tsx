"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { portalInputClass, portalPanelBorderClass } from "@/components/dashboard/portal/portal-design-tokens";
import { PortalPanel, PortalSectionHeader } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { cn } from "@/lib/utils";
import type { InterviewSettings } from "@/types/interview.types";

const FIELDS = [
  { key: "minutes", label: "Length in minutes", min: 15, max: 240 },
  { key: "gapMinutes", label: "Gap after each, in minutes", min: 0, max: 120 },
] as const;

/** How long a campaign's interviews are, and how much time there is between them. */
export function CampaignInterviewSettings({ campaignId, timesChanged }: { campaignId: string; /** Goes up when the free times might have. */ timesChanged: number }) {
  const [settings, setSettings] = useState<InterviewSettings | null>(null);
  const [draft, setDraft] = useState({ minutes: "", gapMinutes: "" });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const path = `/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/interview-settings`;

  const show = useCallback((loaded: InterviewSettings) => {
    setSettings(loaded);
    setDraft({ minutes: String(loaded.minutes), gapMinutes: String(loaded.gapMinutes) });
  }, []);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setError(null);
    interviewRequest<InterviewSettings>(path)
      .then((loaded) => current && show(loaded))
      .catch((problem) => current && setError(messageFrom(problem)));
    return () => {
      current = false;
    };
  }, [path, show, attempt]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      show(
        await interviewRequest<InterviewSettings>(path, {
          method: "PUT",
          body: { minutes: Number(draft.minutes), gapMinutes: Number(draft.gapMinutes) },
        }),
      );
      setSaved(true);
    } catch (problem) {
      setError(messageFrom(problem));
    } finally {
      setBusy(false);
    }
  };
  // Only the count, so a length they're typing isn't lost.
  useEffect(() => {
    if (timesChanged === 0) return;
    let current = true;
    interviewRequest<InterviewSettings>(path)
      .then(({ freeTimes }) => current && setSettings((known) => known && { ...known, freeTimes }))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [path, timesChanged]);
  const changed = settings && FIELDS.some(({ key }) => draft[key] !== String(settings[key]));

  return (
    <PortalPanel padding={false} className="overflow-hidden">
      <div className={cn("border-b p-4", portalPanelBorderClass)}>
        <PortalSectionHeader title="Interview length" description="Changes are for new bookings. Interviews already booked keep their times." />
      </div>
      <div className="space-y-4 p-4 text-sm">
        {settings ? (
          <>
            <form
              className="flex flex-col gap-4 sm:flex-row sm:items-end"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              {FIELDS.map(({ key, label, min, max }) => (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`${id}-${key}`}>{label}</Label>
                  <Input
                    id={`${id}-${key}`}
                    type="number"
                    inputMode="numeric"
                    required
                    min={min}
                    max={max}
                    className={cn(portalInputClass, "h-11 text-foreground sm:w-48")}
                    value={draft[key]}
                    disabled={busy}
                    onChange={(event) => {
                      setSaved(false);
                      setDraft({ ...draft, [key]: event.target.value });
                    }}
                  />
                </div>
              ))}
              <Button type="submit" variant="outline" className="h-11" disabled={busy || !changed}>
                {busy ? "Saving…" : "Save"}
              </Button>
            </form>
            <p role="status" className="text-muted-foreground">
              {saved ? "Saved. " : ""}
              {settings.freeTimes === 0
                ? "There are no free times for candidates to book. Add some below, or ask the assessors to."
                : `${settings.freeTimes} free ${settings.freeTimes === 1 ? "time" : "times"} for candidates to book.`}
            </p>
          </>
        ) : error ? (
          <Button type="button" variant="outline" className="h-11" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </Button>
        ) : (
          <p className="text-muted-foreground">Loading…</p>
        )}
        {error ? <p role="alert" className="text-destructive">{error}</p> : null}
      </div>
    </PortalPanel>
  );
}
