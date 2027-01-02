/**
 * How a candidate knows one application from another: the role and when their
 * assessment starts. They can come back for the same role, so it needs both.
 * Campaign and session names are the hiring team's own, so never show those.
 */
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });

/** Such as "12 January 2027". Null if there's no date yet. */
export function assessmentDay(startsAt?: string | null): string | null {
  const when = startsAt ? new Date(startsAt) : null;
  return when && !Number.isNaN(when.getTime()) ? DAY.format(when) : null;
}

/** Such as "Call handler, 12 January 2027". */
export function applicationName(role: string, startsAt?: string | null): string {
  const day = assessmentDay(startsAt);
  return day ? `${role}, ${day}` : role;
}
