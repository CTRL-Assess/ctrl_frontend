import { passToBackend } from "@/lib/interviews/bff";

/** Sending a candidate to interview, and changing one. The report lists them. */
const handler = passToBackend<{ candidateSessionId: string; path?: string[] }>({
  role: "hiring_manager",
  path: ({ candidateSessionId, path = [] }) => ["assignments", candidateSessionId, "interviews", ...path],
  failure: "The interview could not be changed",
});

export { handler as DELETE, handler as POST, handler as PUT };
