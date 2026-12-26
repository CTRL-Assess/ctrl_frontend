import { passToBackend } from "@/lib/interviews/bff";

/** A candidate's own interviews, the times they can book, and booking one. */
const handler = passToBackend<{ path?: string[] }>({
  role: "candidate",
  path: ({ path = [] }) => ["candidate", "interviews", ...path],
  failure: "We couldn't load your interviews",
});

export { handler as GET, handler as POST, handler as PUT };
