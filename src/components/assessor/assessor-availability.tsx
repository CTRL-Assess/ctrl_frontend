"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { BriefCard, BriefCardTitle, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PageHeader } from "@/components/dashboard/brief/page-header";
import { isWholeTime, TimeFields } from "@/components/dashboard/interviews/time-fields";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAssessorPortal } from "@/context/assessor-portal-provider";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { ASSESSOR_HOME } from "@/lib/assessor-nav";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { byDay, formatInterviewDay, formatTimeRange } from "@/lib/interviews/times";
import { cn } from "@/lib/utils";
import type { AssessorAvailability } from "@/types/interview.types";

const NOTICE = [0, 2, 12, 24, 48, 72, 168, 336];
function noticeLabel(hours: number) {
  if (hours === 0) return "No notice";
  if (hours < 48) return `${hours} hours`;
  return hours % 24 === 0 ? `${hours / 24} days` : `${hours} hours`;
}

const names = new Intl.ListFormat("en-GB");

/** The parts of the page, so an answer shows beside what was pressed. */
type Place = "named" | "add" | "times" | "notice";

function Part({ title, about, children }: { title: string; about?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <BriefCard aria-labelledby={id}>
      <BriefCardTitle id={id}>{title}</BriefCardTitle>
      {about ? <p className="mt-0.5 max-w-[46rem] text-pretty text-[0.9375rem] text-muted-foreground">{about}</p> : null}
      {children}
    </BriefCard>
  );
}

/** A time the hiring manager put them down for, until they say they can't. */
function NamedTime({ time, busy, onDrop }: { time: AssessorAvailability["named"][number]; busy: boolean; onDrop: () => void }) {
  const { startsAt, endsAt, others } = time;
  const label = `${formatInterviewDay(startsAt)}, ${formatTimeRange(startsAt, endsAt)}`;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3.5" aria-label={label}>
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold tabular-nums">{label}</p>
        <p className="break-words text-[0.9375rem] text-muted-foreground">{others.length > 0 ? `With ${names.format(others)}` : "Nobody else is down for it"}</p>
      </div>
      <AlertDialog>
        <AlertDialogTrigger asChild><Button type="button" variant="outline" className="h-10" disabled={busy}>I can&apos;t do this</Button></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tell the hiring manager you can&apos;t do this?</AlertDialogTitle>
            <AlertDialogDescription>{label}. Any interviews already booked with you stay yours.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onDrop}>Tell them</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/** When an assessor is free for one campaign. Candidates book from these times. */
export function AssessorAvailabilityPage({ campaignId }: { campaignId: string }) {
  const title = useAssessorPortal().campaigns.find(({ id }) => id === campaignId)?.title;
  const [availability, setAvailability] = useState<AssessorAvailability | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ place: Place; text: string; failed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [time, setTime] = useState({ date: "", from: "09:00", to: "17:00", weeks: 1 });
  const id = useId();
  const path = `/assessor/campaigns/${encodeURIComponent(campaignId)}`;

  const load = useCallback(async (quiet = false) => {
    try {
      setAvailability(await interviewRequest<AssessorAvailability>(`${path}/availability`));
      setLoadError(null);
      return true;
    } catch (problem) {
      if (!quiet) setLoadError(messageFrom(problem));
      return false;
    }
  }, [path]);
  useEffect(() => void load(), [load]);
  // While something is being saved, its answer is newer than anything this could load.
  usePortalReload((quiet) => (busy ? Promise.resolve(true) : load(quiet)));

  /** Every change answers with everything that's saved now. */
  const change = async (place: Place, work: () => Promise<AssessorAvailability>, done: string) => {
    setBusy(true);
    setAnswer(null);
    try {
      setAvailability(await work());
      setAnswer({ place, text: done, failed: false });
    } catch (problem) {
      setAnswer({ place, text: messageFrom(problem), failed: true });
    } finally {
      setBusy(false);
    }
  };
  /** Always on the page, so a screen reader hears it change. */
  const said = (place: Place) => {
    const here = answer?.place === place ? answer : null;
    return (
      <>
        <p role="status" className="text-[0.9375rem] text-muted-foreground">{here && !here.failed ? here.text : ""}</p>
        {here?.failed ? <p role="alert" className="text-[0.9375rem] text-destructive">{here.text}</p> : null}
      </>
    );
  };

  return (
    <>
      <PageHeader
        title="When you're free"
        back={{ href: ASSESSOR_HOME, label: "Interviews" }}
        lead={title ? `For ${title}. All times are UK time.` : "All times are UK time."}
      />
      {/* Above the parts, because the one it was pressed in may be gone. */}
      <div className={answer?.place === "named" ? "mb-5" : undefined}>{said("named")}</div>
      {availability === null ? (
        loadError ? (
          <PortalAlert tone="error">
            <div role="alert">
              <p>{loadError}</p>
              <Button type="button" variant="outline" className="mt-3 h-10" onClick={() => void load()}>Try again</Button>
            </div>
          </PortalAlert>
        ) : <BriefLoading label="Loading your times…" rows={4} />
      ) : (
        <div className="max-w-[60rem] space-y-7">
          {availability.named.length > 0 ? (
            <Part title="Times you're down for" about="The hiring manager chose you for these, and candidates can book them. You're conducting whatever is booked.">
              <ul className="mt-2 divide-y divide-border" aria-label="Times you're down for">
                {availability.named.map((one) => (
                  <NamedTime
                    key={one.id}
                    time={one}
                    busy={busy}
                    onDrop={() => void change("named", () => interviewRequest<AssessorAvailability>(`${path}/named-times/${one.id}`, { method: "DELETE" }), "Done. The hiring manager has been told.")}
                  />
                ))}
              </ul>
            </Part>
          ) : null}
          <Part
            title="Add a time"
            about={`Interviews take ${availability.minutes} minutes${availability.gapMinutes ? `, with ${availability.gapMinutes} minutes after each` : ""}. Add the whole time you're free and candidates choose within it.`}
          >
            <form
              className="mt-4 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void change("add", () => interviewRequest<AssessorAvailability>(`${path}/availability`, { method: "POST", body: time }), "Added.");
              }}
            >
              <TimeFields time={time} onChange={setTime} />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" className="h-10" disabled={busy || !isWholeTime(time)}>Add this time</Button>
                {said("add")}
              </div>
            </form>
          </Part>

          <Part title="Your times" about="Removing one doesn't cancel an interview that's already booked.">
            {availability.times.length === 0 ? (
              <p className="mt-3">You haven&apos;t added any. Candidates can&apos;t book you until you do.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border" aria-label="Your times">
                {byDay(availability.times).map(({ day, times }) => (
                  <li key={day} className="flex flex-col gap-x-6 gap-y-1 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                    <h3 className="font-semibold sm:leading-10">{day}</h3>
                    <ul className="space-y-1" aria-label={day}>
                      {times.map((one) => (
                        <li key={one.id} className="flex min-h-10 items-center justify-between gap-4 tabular-nums">
                          {formatTimeRange(one.startsAt, one.endsAt)}
                          <Button
                            type="button"
                            variant="ghost"
                            className="h-10 max-sm:-mr-4"
                            disabled={busy}
                            aria-label={`Remove ${formatInterviewDay(one.startsAt)}, ${formatTimeRange(one.startsAt, one.endsAt)}`}
                            onClick={() => void change("times", () => interviewRequest<AssessorAvailability>(`${path}/availability/${one.id}`, { method: "DELETE" }), "Removed.")}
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
            {said("times")}
          </Part>

          <Part title="Notice" about={<span id={`${id}-notice-help`}>Candidates can&apos;t book you any sooner than this.</span>}>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="ctrl-field w-full sm:w-60">
                <Label htmlFor={`${id}-notice`}>Notice you need</Label>
                <Select
                  value={String(availability.noticeHours)}
                  disabled={busy}
                  onValueChange={(hours) => void change("notice", () => interviewRequest<AssessorAvailability>(`${path}/notice`, { method: "PUT", body: { hours: Number(hours) } }), "Saved.")}
                >
                  <SelectTrigger id={`${id}-notice`} aria-describedby={`${id}-notice-help`} className={cn(portalInputClass, "h-11 text-foreground")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[...new Set([...NOTICE, availability.noticeHours])].sort((a, b) => a - b).map((hours) => (
                      <SelectItem key={hours} value={String(hours)}>{noticeLabel(hours)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {said("notice")}
            </div>
          </Part>
        </div>
      )}
    </>
  );
}
