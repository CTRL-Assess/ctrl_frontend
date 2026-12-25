import { passToBackend } from "@/lib/interviews/bff";

/** The questions a campaign's interviews ask, and what there is to choose from. */
const handler = passToBackend<{ campaignId: string }>({
  role: "hiring_manager",
  path: ({ campaignId }) => ["campaigns", campaignId, "interview-questions"],
  failure: "The interview questions could not be loaded",
});

export { handler as GET, handler as PUT };
