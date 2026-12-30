import { passToBackend } from "@/lib/interviews/bff";

/** Candidates who have written to them. What was said isn't in the list. */
export const GET = passToBackend({ role: "hiring_manager", path: () => ["candidate-messages"], failure: "We couldn't load your candidates' messages. Try again." });
