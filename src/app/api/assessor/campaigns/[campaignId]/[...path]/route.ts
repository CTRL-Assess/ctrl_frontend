import { passToBackend } from "@/lib/interviews/bff";

/** When the assessor is free for one campaign, and how much notice they want. */
const handler = passToBackend<{ campaignId: string; path: string[] }>({
  role: "assessor",
  path: ({ campaignId, path }) => ["assessor", "campaigns", campaignId, ...path],
  failure: "Your free times could not be loaded",
});

export { handler as DELETE, handler as GET, handler as POST, handler as PUT };
