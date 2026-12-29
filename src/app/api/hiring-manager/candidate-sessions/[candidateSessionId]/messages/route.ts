import { passToBackend } from "@/lib/interviews/bff";

/** One candidate's messages, and replying to them. */
const route = passToBackend<{ candidateSessionId: string }>({ role: "hiring_manager", path: ({ candidateSessionId }) => ["assignments", candidateSessionId, "messages"], failure: "We couldn't open these messages. Try again." });

export { route as GET, route as POST };
