import { passToBackend } from "@/lib/interviews/bff";

/** For a message that doesn't need a reply. */
export const POST = passToBackend<{ candidateSessionId: string }>({ role: "hiring_manager", path: ({ candidateSessionId }) => ["assignments", candidateSessionId, "messages", "done"], failure: "We couldn't save that. Try again." });
