import type { AssessorInterview } from "@/types/interview.types";

/** Booked, and not over yet. */
export const isAhead = ({ status, endsAt }: AssessorInterview) => status === "booked" && new Date(endsAt) > new Date();

/** Sorts interviews by what the assessor has to do about them. */
export function sortInterviews(interviews: readonly AssessorInterview[]) {
  const mine = ({ myStatus }: AssessorInterview) => myStatus === "conducting";
  const late = ({ myStatus }: AssessorInterview) => myStatus === "absent";
  return {
    asked: interviews.filter((one) => isAhead(one) && one.myStatus === "asked"),
    booked: interviews.filter((one) => isAhead(one) && (mine(one) || late(one))),
    others: interviews.filter((one) => isAhead(one) && !mine(one) && !late(one) && one.myStatus !== "asked"),
    // Newest first. Ones they were asked about but never answered are left out.
    finished: interviews.filter((one) => !isAhead(one) && mine(one) && !one.waitingForMe).reverse(),
    /** Handed in by someone else, and waiting for whether this person agrees. */
    toConfirm: interviews.filter((one) => !isAhead(one) && mine(one) && one.waitingForMe),
  };
}
