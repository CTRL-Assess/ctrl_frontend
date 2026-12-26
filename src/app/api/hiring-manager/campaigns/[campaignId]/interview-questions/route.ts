import { passToBackend } from "@/lib/interviews/bff";

/** The questions a campaign's interviews ask, and what there is to choose from. */
const handler = passToBackend<{ campaignId: string }>({
  role: "hiring_manager",
  path: ({ campaignId }) => ["campaigns", campaignId, "interview-questions"],
  failure: "We couldn't load the interview questions",
});

export { handler as GET, handler as PUT };
