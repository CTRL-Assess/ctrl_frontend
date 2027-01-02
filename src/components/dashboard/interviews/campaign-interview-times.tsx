"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { PortalAlert, PortalPanel, PortalSectionHeader } from "@/components/dashboard/portal/portal-ui";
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
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { interviewRequest, messageFrom, type InterviewRequest } from "@/lib/interviews/client";
import { ASSESSORS_NEEDED, MOST_ASSESSORS } from "@/lib/interviews/form";
import { byDay, formatInterviewDate, formatInterviewDay, formatTimeRange } from "@/lib/interviews/times";
import type { InterviewTime, InterviewTimes } from "@/types/interview.types";
import { useScrollHere } from "./campaign-interview-link";
import { isTooSoon, isWholeTime, MANAGER_NOTICE_HOURS, TimeFields, type TimeDraft } from "./time-fields";

const names = new Intl.ListFormat("en-GB");
const touch = "h-11 sm:h-9";
const nameList = (people: readonly { name: string }[]) => names.format(people.map(({ name }) => name));

/** Chosen assessors' ids, or null for everyone on the campaign. */
type Chosen = string[] | null;
const isEnough = (chosen: Chosen) => chosen === null || chosen.length >= ASSESSORS_NEEDED;

function WhoFields({ assessors, chosen, onChange }: { assessors: InterviewTimes["assessors"]; chosen: Chosen; onChange: (chosen: Chosen) => void }) {
  const id = useId();
  const full = chosen !== null && chosen.length >= MOST_ASSESSORS;
  return (
    <div>
      <p id={id} className="font-semibold">Who interviews</p>
      <RadioGroup aria-labelledby={id} value={chosen ? "named" : "open"} onValueChange={(value) => onChange(value === "open" ? null : [])} className="mt-2 gap-1">
        <label className="flex min-h-11 items-center gap-3 sm:min-h-9">
          <RadioGroupItem value="open" />Anyone on this campaign. They&apos;re all asked once it&apos;s booked, and the first two to say yes do it.
        </label>
        <label className="flex min-h-11 items-center gap-3 sm:min-h-9">
          <RadioGroupItem value="named" />People I choose, two or more. They don&apos;t have to say yes, but can drop out.
        </label>
      </RadioGroup>
      {chosen ? (
        <ul aria-label="Assessors to choose" className="mt-2 grid gap-x-6 border-l-2 border-border pl-4 sm:grid-cols-2">
          {assessors.map(({ id: one, name }) => (
            <li key={one}>
              <label className="flex min-h-11 items-center gap-3 break-words sm:min-h-9">
                <Checkbox
                  checked={chosen.includes(one)}
                  disabled={full && !chosen.includes(one)}
                  onCheckedChange={(ticked) => onChange(ticked === true ? [...chosen, one] : chosen.filter((other) => other !== one))}
                />
                {name}
              </label>
            </li>
          ))}
        </ul>
      ) : null}
      {full && assessors.length > chosen.length ? <p role="status" className="mt-2 text-muted-foreground">That&apos;s the most one interview can have. Untick someone to swap them.</p> : null}
    </div>
  );
}

/** Someone chosen hasn't said they're free, so it isn't saved yet. */
function NotFree({ people, busy, onGoAhead, onCancel }: { people: string[]; busy: boolean; onGoAhead: () => void; onCancel: () => void }) {
  return (
    <PortalAlert tone="warning">
      <p>{names.format(people)} {people.length === 1 ? "hasn't" : "haven't"} said they&apos;re free then.</p>
      <p className="mt-1 font-normal">You can still go ahead. We&apos;ll email them, and they can say no.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" className={touch} disabled={busy} onClick={onGoAhead}>Go ahead anyway</Button>
        <Button type="button" variant="ghost" className={touch} disabled={busy} onClick={onCancel}>Go back</Button>
      </div>
    </PortalAlert>
  );
}

function TimeRow({
  time,
  assessors,
  busy,
  save,
  remove,
}: {
  time: InterviewTime;
  assessors: InterviewTimes["assessors"];
  busy: boolean;
  /** Gives back who hasn't said they're free, if that stopped it. */
  save: (chosen: Chosen, anyway: boolean) => Promise<string[] | null>;
  remove: () => void;
}) {
  const [chosen, setChosen] = useState<Chosen | undefined>(undefined);
  const [notFree, setNotFree] = useState<string[] | null>(null);
  const people = time.assessors;
  const label = `${formatInterviewDay(time.startsAt)}, ${formatTimeRange(time.startsAt, time.endsAt)}`;
  const put = async (anyway: boolean) => {
    const stopped = await save(chosen!, anyway);
    setNotFree(stopped?.length ? stopped : null);
    if (stopped?.length === 0) setChosen(undefined);
  };
  return (
    <li className="space-y-3 py-2" aria-label={label}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="font-medium tabular-nums">
            {formatTimeRange(time.startsAt, time.endsAt)}
            {time.booked > 0 ? <span className="font-normal text-muted-foreground"> · {time.booked} booked</span> : null}
          </p>
          <p className="break-words text-muted-foreground">
            {people === null ? "Anyone on this campaign" : people.length > 0 ? nameList(people) : "Nobody"}
          </p>
          {people && people.length < ASSESSORS_NEEDED ? (
            <p className="font-medium">
              {people.length === 0 ? "Everyone has dropped out, so candidates can't book this." : "Only one person is left. Candidates can still book it."}
            </p>
          ) : null}
        </div>
        {chosen === undefined ? (
          <div className="flex gap-2">
            <Button type="button" variant="outline" className={touch} disabled={busy} aria-label={`Change who interviews on ${label}`} onClick={() => setChosen(people && people.map(({ id }) => id))}>Change</Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="ghost" className={touch} disabled={busy} aria-label={`Remove ${label}`}>Remove</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remove {label}?</AlertDialogTitle>
                  <AlertDialogDescription className="leading-6">
                    Candidates won&apos;t be able to book it.
                    {time.booked > 0 ? " Interviews already booked will still go ahead." : ""}
                    {people && people.length > 0 ? ` We'll email ${nameList(people)}.` : ""}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep it</AlertDialogCancel>
                  <AlertDialogAction onClick={remove}>Remove this time</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        ) : null}
      </div>
      {chosen !== undefined ? (
        <div className="space-y-4 rounded-md border border-border bg-muted/30 p-4">
          <WhoFields assessors={assessors} chosen={chosen} onChange={(next) => { setChosen(next); setNotFree(null); }} />
          {time.booked > 0 ? <p className="text-muted-foreground">Interviews already booked keep the people they have.</p> : null}
          {notFree ? (
            <NotFree people={notFree} busy={busy} onGoAhead={() => void put(true)} onCancel={() => setNotFree(null)} />
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" className={touch} disabled={busy || !isEnough(chosen)} onClick={() => void put(false)}>Save</Button>
              <Button type="button" variant="ghost" className={touch} disabled={busy} onClick={() => setChosen(undefined)}>Cancel</Button>
            </div>
          )}
        </div>
      ) : null}
    </li>
  );
}

/** The times assessors added themselves, which only they can change. */
function OwnTimes({ assessors }: Pick<InterviewTimes, "assessors">) {
  return (
    <details>
      <summary className="cursor-pointer font-medium text-primary">When assessors say they&apos;re free</summary>
      <ul aria-label="When assessors say they're free" className="mt-3 divide-y divide-border rounded-md border border-border">
        {assessors.map(({ id, name, free }) => (
          <li key={id} className="grid gap-x-4 gap-y-1 p-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <span className="break-words font-medium">{name}</span>
            {free.length > 0 ? (
              <ul className="space-y-0.5 tabular-nums">
                {free.map(({ startsAt, endsAt }) => <li key={startsAt}>{formatInterviewDate(startsAt)}, {formatTimeRange(startsAt, endsAt)}</li>)}
              </ul>
            ) : (
              <span className="text-muted-foreground">Hasn&apos;t added any times</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

const NEW_TIME: TimeDraft = { date: "", from: "09:00", to: "12:00", weeks: 1 };

/** Times the hiring manager adds for candidates to book, and who does them. */
export function CampaignInterviewTimes({ campaignId, onChange }: { campaignId: string; /** The free times have changed. */ onChange: () => void }) {
  const [data, setData] = useState<InterviewTimes | null>(null);
  const [time, setTime] = useState(NEW_TIME);
  const [chosen, setChosen] = useState<Chosen>(null);
  const [notFree, setNotFree] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [error, setError] = useState<string | null>(null);
  const path = `/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/interview-times`;

  const load = useCallback(async () => {
    try {
      setData(await interviewRequest<InterviewTimes>(path));
      setError(null);
    } catch (problem) {
      setError(messageFrom(problem));
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);
  const panel = useScrollHere("interview-times", data !== null);

  /** Gives back who hasn't said they're free, or null if it was refused. */
  const send = async (rest: string, request: InterviewRequest, done: string): Promise<string[] | null> => {
    setBusy(true);
    setError(null);
    setSaid("");
    try {
      const { notFree: people = [] } = await interviewRequest<{ notFree?: string[] }>(`${path}${rest}`, request);
      if (people.length === 0) {
        await load();
        setSaid(done);
        onChange();
      }
      return people;
    } catch (problem) {
      setError(messageFrom(problem));
      return null;
    } finally {
      setBusy(false);
    }
  };
  const add = async (anyway: boolean) => {
    const people = await send("", { method: "POST", body: { time, named: { membershipIds: chosen, anyway } } }, "Added.");
    setNotFree(people?.length ? people : null);
    if (people?.length === 0) setTime({ ...time, date: "" });
  };

  return (
    <section ref={panel} id="interview-times" aria-label="Interview times" className="scroll-mt-32 min-[860px]:scroll-mt-20">
      <PortalPanel padding={false} className="overflow-hidden rounded-xl">
        <div className="px-4 pt-5 sm:px-5">
          <PortalSectionHeader title="Interview times" description={`Each time has to start at least ${MANAGER_NOTICE_HOURS} hours from now, so candidates get some notice. All times are UK time.`} />
        </div>
        <div className="space-y-5 px-4 pb-5 pt-4 text-sm sm:px-5">
          {error ? <p role="alert" className="text-destructive">{error}</p> : null}
          {!data ? (
            error ? <Button type="button" variant="outline" className="h-11" onClick={() => void load()}>Try again</Button> : <p className="text-muted-foreground">Loading…</p>
          ) : data.assessors.length === 0 ? (
            <p className="text-muted-foreground">Add assessors first. They need to accept their invitation before you can give them interviews.</p>
          ) : (
            <>
              <form
                aria-label="Add an interview time"
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void add(false);
                }}
              >
                <TimeFields time={time} noticeHours={MANAGER_NOTICE_HOURS} onChange={(next) => { setTime(next); setNotFree(null); }} />
                <WhoFields assessors={data.assessors} chosen={chosen} onChange={(next) => { setChosen(next); setNotFree(null); }} />
                {notFree ? (
                  <NotFree people={notFree} busy={busy} onGoAhead={() => void add(true)} onCancel={() => setNotFree(null)} />
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" className="h-11" disabled={busy || !isWholeTime(time) || isTooSoon(time, MANAGER_NOTICE_HOURS) || !isEnough(chosen)}>Add this time</Button>
                    <p role="status" className="text-muted-foreground">{said}</p>
                  </div>
                )}
              </form>
              {data.times.length > 0 ? (
                <ul aria-label="Times you've added" className="divide-y divide-border border-t border-border">
                  {byDay(data.times).map(({ day, times }) => (
                    <li key={day} className="py-3 last:pb-0">
                      <h3 className="font-semibold">{day}</h3>
                      <ul aria-label={day} className="divide-y divide-border">
                        {times.map((one) => (
                          <TimeRow
                            key={one.id}
                            time={one}
                            assessors={data.assessors}
                            busy={busy}
                            save={(membershipIds, anyway) => send(`/${one.id}`, { method: "PUT", body: { membershipIds, anyway } }, "Saved.")}
                            remove={() => void send(`/${one.id}`, { method: "DELETE" }, one.booked > 0 ? "Removed. Interviews already booked are still going ahead." : "Removed.")}
                          />
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              ) : null}
              <OwnTimes assessors={data.assessors} />
            </>
          )}
        </div>
      </PortalPanel>
    </section>
  );
}
