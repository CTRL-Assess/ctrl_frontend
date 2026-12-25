import { passToBackend } from "@/lib/interviews/bff";

/** A candidate's own interviews, the times they can book, and booking one. */
const handler = passToBackend<{ path?: string[] }>({
  role: "candidate",
  path: ({ path = [] }) => ["candidate", "interviews", ...path],
  failure: "Your interviews could not be loaded",
});

export { handler as GET, handler as POST, handler as PUT };
