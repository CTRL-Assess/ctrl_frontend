"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { portalInputClass, portalPanelBorderClass } from "@/components/dashboard/portal/portal-design-tokens";
import { PortalAlert, PortalPageHeader, PortalPanel, PortalSectionHeader } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { byDay, formatInterviewDay, formatTimeRange, ukDate } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";
import type { AssessorCampaign } from "@/types/assessor.types";
import type { AssessorAvailability } from "@/types/interview.types";

const WEEKS = [1, 2, 4, 6, 8, 12, 26];
const weeksLabel = (weeks: number) => (weeks === 1 ? "Just this day" : `Every week for ${weeks} weeks`);

const NOTICE = [0, 2, 12, 24, 48, 72, 168, 336];
function noticeLabel(hours: number) {
  if (hours === 0) return "No notice";
  if (hours < 48) return `${hours} hours`;
  return hours % 24 === 0 ? `${hours / 24} days` : `${hours} hours`;
}

/** When an assessor is free for one campaign. Candidates book from these times. */
export function AssessorAvailabilityPage({ campaignId }: { campaignId: string }) {
  const [title, setTitle] = useState<string | null>(null);
  const [availability, setAvailability] = useState<AssessorAvailability | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const [time, setTime] = useState({ date: "", from: "09:00", to: "17:00", weeks: 1 });
  const id = useId();
  const path = `/assessor/campaigns/${encodeURIComponent(campaignId)}`;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [campaigns, loaded] = await Promise.all([
        interviewRequest<AssessorCampaign[]>("/assessor/campaigns"),
        interviewRequest<AssessorAvailability>(`${path}/availability`),
      ]);
      setTitle(campaigns.find((campaign) => campaign.id === campaignId)?.title ?? null);
      setAvailability(loaded);
    } catch (problem) {
      setLoadError(messageFrom(problem));
    }
  }, [campaignId, path]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Every change answers with everything that's saved now. */
  const change = async (work: () => Promise<AssessorAvailability>, done: string) => {
    setBusy(true);
    setError(null);
    setSaid("");
    try {
      setAvailability(await work());
      setSaid(done);
    } catch (problem) {
      setError(messageFrom(problem));
    } finally {
      setBusy(false);
    }
  };
  const field = cn(portalInputClass, "h-11 text-foreground");

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PortalPageHeader
        title="When you're free"
        description={title ? `For ${title}. All times are UK time.` : "All times are UK time."}
        icon={CalendarPlus}
      />
      {loadError ? (
        <PortalAlert tone="error">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>{loadError}</p>
            <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        </PortalAlert>
      ) : availability === null ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your times…
        </p>
      ) : (
        <>
          <PortalPanel padding={false}>
            <div className={cn("border-b p-4 sm:p-5", portalPanelBorderClass)}>
              <PortalSectionHeader
                title="Add a time"
                description={`Interviews take ${availability.minutes} minutes${availability.gapMinutes ? `, with ${availability.gapMinutes} minutes after each` : ""}. Add the whole time you're free and candidates choose within it.`}
              />
            </div>
            <form
              className="space-y-4 p-4 sm:p-5"
              onSubmit={(event) => {
                event.preventDefault();
                void change(
                  () => interviewRequest<AssessorAvailability>(`${path}/availability`, { method: "POST", body: time }),
                  "Added.",
                );
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor={`${id}-date`}>Date</Label>
                  <Input id={`${id}-date`} type="date" required min={ukDate(new Date())} className={field} value={time.date} onChange={(event) => setTime({ ...time, date: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${id}-from`}>From</Label>
                  <Input id={`${id}-from`} type="time" required step={300} className={field} value={time.from} onChange={(event) => setTime({ ...time, from: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${id}-to`}>To</Label>
                  <Input id={`${id}-to`} type="time" required step={300} className={field} value={time.to} onChange={(event) => setTime({ ...time, to: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${id}-weeks`}>Repeat</Label>
                  <Select value={String(time.weeks)} onValueChange={(weeks) => setTime({ ...time, weeks: Number(weeks) })}>
                    <SelectTrigger id={`${id}-weeks`} className={field}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {WEEKS.map((weeks) => <SelectItem key={weeks} value={String(weeks)}>{weeksLabel(weeks)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {time.from && time.to && time.from >= time.to ? (
                <p className="text-sm text-destructive">The end has to be after the start.</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" className="h-11" disabled={busy || !time.date || !time.from || !time.to || time.from >= time.to}>
                  Add this time
                </Button>
                <p role="status" className="text-sm text-muted-foreground">{said}</p>
              </div>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            </form>
          </PortalPanel>

          <PortalPanel padding={false}>
            <div className={cn("border-b p-4 sm:p-5", portalPanelBorderClass)}>
              <PortalSectionHeader
                title="Your times"
                description="Removing one doesn't cancel an interview that's already booked."
              />
            </div>
            {availability.times.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground sm:p-5">
                You haven&apos;t added any. Candidates can&apos;t book you until you do.
              </p>
            ) : (
              <ul className="divide-y divide-border" aria-label="Your times">
                {byDay(availability.times).map(({ day, times }) => (
                  <li key={day} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:px-5">
                    <h3 className="text-sm font-semibold text-foreground sm:py-2">{day}</h3>
                    <ul className="space-y-1" aria-label={day}>
                      {times.map((one) => (
                        <li key={one.id} className="flex items-center justify-between gap-4 text-sm tabular-nums">
                          {formatTimeRange(one.startsAt, one.endsAt)}
                          <Button
                            type="button"
                            variant="ghost"
                            className="h-11 sm:h-9"
                            disabled={busy}
                            aria-label={`Remove ${formatInterviewDay(one.startsAt)}, ${formatTimeRange(one.startsAt, one.endsAt)}`}
                            onClick={() =>
                              void change(
                                () => interviewRequest<AssessorAvailability>(`${path}/availability/${one.id}`, { method: "DELETE" }),
                                "Removed.",
                              )
                            }
                          >
                            Remove
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </PortalPanel>

          <PortalPanel className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Label htmlFor={`${id}-notice`}>Notice you need</Label>
              <p id={`${id}-notice-help`} className="mt-1 text-sm text-muted-foreground">
                Candidates can&apos;t book you any sooner than this.
              </p>
            </div>
            <Select
              value={String(availability.noticeHours)}
              disabled={busy}
              onValueChange={(hours) =>
                void change(
                  () => interviewRequest<AssessorAvailability>(`${path}/notice`, { method: "PUT", body: { hours: Number(hours) } }),
                  "Saved.",
                )
              }
            >
              <SelectTrigger id={`${id}-notice`} aria-describedby={`${id}-notice-help`} className={cn(field, "sm:w-48")}><SelectValue /></SelectTrigger>
              <SelectContent>
                {[...new Set([...NOTICE, availability.noticeHours])].sort((a, b) => a - b).map((hours) => (
                  <SelectItem key={hours} value={String(hours)}>{noticeLabel(hours)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PortalPanel>
        </>
      )}
    </div>
  );
}
