/**
 * What a client user can be allowed to open. The backend decides and checks
 * every request; this is only for wording and for what to show. Keep the keys
 * the same as CLIENT_AREAS in the backend's `src/auth/roles/client.ts`.
 */
export const CLIENT_AREAS = [
  {
    key: "final_candidates",
    label: "Final candidates",
    description: "See candidates who were passed on, track their checks and contact them.",
  },
  {
    key: "reports",
    label: "Assessment reports",
    description: "See how final candidates scored. Needs Final candidates.",
  },
  {
    key: "team",
    label: "Team",
    description: "Invite and remove people, and choose what they can open.",
  },
  {
    key: "billing",
    label: "Billing",
    description: "Pay invoices, change the plan and get billing emails.",
  },
  {
    key: "agreement",
    label: "Agreement",
    description: "Read and accept your organisation's agreement with CTRL.",
  },
  {
    key: "activity_log",
    label: "Activity log",
    description: "See who did what, and when.",
  },
] as const;

export type ClientArea = (typeof CLIENT_AREAS)[number]["key"];

const ALL: readonly ClientArea[] = CLIENT_AREAS.map(({ key }) => key);

/** Owners always have the rest, and switch these two on for themselves. */
export const OWNER_CHOICES: readonly ClientArea[] = ["final_candidates", "reports"];

export const CLIENT_PRESETS: ReadonlyArray<{
  label: string;
  areas: readonly ClientArea[];
}> = [
  { label: "Recruitment", areas: ["final_candidates"] },
  { label: "Finance", areas: ["billing", "agreement"] },
  { label: "Full access", areas: ALL },
];

/** One main owner, who can change the sub-owners. */
export const ownerTitle = ({ isMainOwner }: { isMainOwner: boolean }) => (isMainOwner ? "Main owner" : "Sub-owner");

export const areaLabel = (area: ClientArea) =>
  CLIENT_AREAS.find(({ key }) => key === area)?.label ?? area;

/** Anything this website doesn't know is dropped. Always in the same order. */
export function toClientAreas(value: unknown): ClientArea[] {
  return Array.isArray(value) ? ALL.filter((area) => value.includes(area)) : [];
}

export const sameAreas = (left: readonly ClientArea[], right: readonly ClientArea[]) =>
  left.length === right.length && left.every((area) => right.includes(area));

/** Reports are about final candidates, so they come and go with them. */
export function toggleArea(
  areas: readonly ClientArea[],
  area: ClientArea,
  on: boolean,
): ClientArea[] {
  const next = new Set(areas);
  if (on) next.add(area);
  else next.delete(area);
  if (area === "reports" && on) next.add("final_candidates");
  if (area === "final_candidates" && !on) next.delete("reports");
  return toClientAreas([...next]);
}
