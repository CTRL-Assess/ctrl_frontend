import { passToBackend } from "@/lib/interviews/bff";

/** How long a campaign's interviews are, and the gap after each. */
const handler = passToBackend<{ campaignId: string }>({
  role: "hiring_manager",
  path: ({ campaignId }) => ["campaigns", campaignId, "interview-settings"],
  failure: "We couldn't load the interview settings",
});

export { handler as GET, handler as PUT };
