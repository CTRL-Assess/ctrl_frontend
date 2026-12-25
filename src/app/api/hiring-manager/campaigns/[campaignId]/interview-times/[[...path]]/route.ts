import { passToBackend } from "@/lib/interviews/bff";

/** The times a hiring manager adds for candidates to book, and who does them. */
const handler = passToBackend<{ campaignId: string; path?: string[] }>({
  role: "hiring_manager",
  path: ({ campaignId, path = [] }) => ["campaigns", campaignId, "interview-times", ...path],
  failure: "The interview times could not be loaded",
});

export { handler as DELETE, handler as GET, handler as POST, handler as PUT };
