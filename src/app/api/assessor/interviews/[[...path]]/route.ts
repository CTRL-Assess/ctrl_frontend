import { passToBackend } from "@/lib/interviews/bff";

/** The assessor's interviews, and everything they do in one. */
const handler = passToBackend<{ path?: string[] }>({
  role: "assessor",
  path: ({ path = [] }) => ["assessor", "interviews", ...path],
  failure: "Your interviews could not be loaded",
});

export { handler as DELETE, handler as GET, handler as POST, handler as PUT };
