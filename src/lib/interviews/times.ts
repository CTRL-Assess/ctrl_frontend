/** Interviews are always in UK time, wherever someone is looking from. */
const inUk = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Europe/London" });

const TIME = inUk({ hour: "2-digit", minute: "2-digit" });
const DAY = inUk({ weekday: "short", day: "numeric", month: "short" });
const FULL_DAY = inUk({ weekday: "long", day: "numeric", month: "long", year: "numeric" });

export const formatInterviewTime = (iso: string) => TIME.format(new Date(iso));
/** Some browsers put a comma after the weekday and some don't. */
const noComma = (day: string) => day.replace(",", "");
/** Such as Thu 7 Jan. */
export const formatInterviewDate = (iso: string) => noComma(DAY.format(new Date(iso)));
/** Such as Thursday 7 January 2027. */
export const formatInterviewDay = (iso: string) => noComma(FULL_DAY.format(new Date(iso)));
export const formatTimeRange = (startsAt: string, endsAt: string) =>
  `${formatInterviewTime(startsAt)} to ${formatInterviewTime(endsAt)}`;

/** A UK date as 2027-01-07, for date fields. */
export const ukDate = (when: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(when);

/** A UK date and time as 2027-01-07T15:05, which sorts like the time itself. */
export const ukDateTime = (when: Date) =>
  `${ukDate(when)}T${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(when)}`;

/** Puts times under the day they're on, keeping their order. */
export function byDay<T extends { startsAt: string }>(times: readonly T[]): { day: string; times: T[] }[] {
  const days = new Map<string, T[]>();
  for (const time of times) {
    const day = formatInterviewDay(time.startsAt);
    days.set(day, [...(days.get(day) ?? []), time]);
  }
  return [...days].map(([day, on]) => ({ day, times: on }));
}
