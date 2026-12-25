/** How long CTRL keeps candidates' records. The backend has the same limits. */
export type OldRecords = {
  /** Null if CTRL has never turned it on. */
  setting: {
    id: string;
    on: boolean;
    months: number;
    reason: string;
    setBy: string;
    setAt: string;
  } | null;
  /** How many records are older than that. Null if no number was given. */
  due: number | null;
};

export const MOST_MONTHS = 120;
export const LONGEST_REASON = 500;

export const inMonths = (months: number) => `${months} month${months === 1 ? "" : "s"}`;

/** What's wrong with what they typed, if anything. */
export function oldRecordsProblem(months: string, reason: string): string | null {
  if (!/^\d+$/.test(months.trim()) || Number(months) < 1 || Number(months) > MOST_MONTHS) {
    return `Enter a whole number of months, from 1 to ${MOST_MONTHS}.`;
  }
  return reason.trim().length < 3 ? "Say why you chose this long." : null;
}

/** What happens if it's turned on, for the person to check first. */
export function whatWillGo(due: number, months: number): string {
  if (due === 0) return `No records are older than ${inMonths(months)} yet. Once one is, it's deleted that night, and can't be brought back.`;
  return due === 1
    ? `1 record is older than ${inMonths(months)}. It will be deleted overnight, and can't be brought back.`
    : `${due.toLocaleString("en-GB")} records are older than ${inMonths(months)}. They will be deleted overnight, and can't be brought back.`;
}
