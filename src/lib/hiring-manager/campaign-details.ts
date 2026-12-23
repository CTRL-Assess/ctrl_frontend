export type CampaignDetailsInput = {
  name: string;
  jobRole: string;
  startDate: string;
  /** Null means the campaign runs until it's deleted. */
  endDate: string | null;
  vacancyCount: number;
  /** Null for remote campaigns. */
  location: string | null;
  assessmentMode: "in_person" | "remote" | "hybrid";
};

const text = (value: unknown, maximum: number) =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= maximum;
const isDate = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

/**
 * Reads the campaign fields being changed and turns them into the backend's
 * names. Fields that weren't sent stay as they are.
 */
export function readCampaignChanges(
  body: unknown,
): { error: string } | { changes: Record<string, unknown> } {
  const input = (
    body && typeof body === "object" ? body : {}
  ) as Partial<Record<keyof CampaignDetailsInput, unknown>>;
  const changes: Record<string, unknown> = {};

  if (input.name !== undefined) {
    if (!text(input.name, 200)) return { error: "Enter a campaign name of up to 200 characters" };
    changes.title = (input.name as string).trim();
  }
  if (input.jobRole !== undefined) {
    if (!text(input.jobRole, 200)) return { error: "Enter a role title of up to 200 characters" };
    changes.jobRole = (input.jobRole as string).trim();
  }
  if (input.startDate !== undefined) {
    if (!isDate(input.startDate)) return { error: "Choose a start date" };
    changes.startDate = new Date(input.startDate as string).toISOString();
  }
  if (input.endDate !== undefined) {
    if (input.endDate !== null && !isDate(input.endDate)) {
      return { error: "End date is not a valid date" };
    }
    changes.endDate =
      input.endDate === null ? null : new Date(input.endDate as string).toISOString();
  }
  if (input.vacancyCount !== undefined) {
    if (!Number.isInteger(input.vacancyCount) || (input.vacancyCount as number) < 1) {
      return { error: "Expected candidates must be at least 1" };
    }
    changes.vacancyCount = input.vacancyCount;
  }
  if (input.location !== undefined) {
    if (input.location !== null && !text(input.location, 500)) {
      return { error: "Enter a site or location" };
    }
    changes.location = input.location === null ? null : (input.location as string).trim();
  }
  if (input.assessmentMode !== undefined) {
    if (!["in_person", "remote", "hybrid"].includes(input.assessmentMode as string)) {
      return { error: "Delivery mode is invalid" };
    }
    changes.assessmentMode = input.assessmentMode;
  }

  return Object.keys(changes).length > 0
    ? { changes }
    : { error: "There are no changes to save" };
}
