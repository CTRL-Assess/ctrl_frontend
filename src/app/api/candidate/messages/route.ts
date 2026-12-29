import { passToBackend } from "@/lib/interviews/bff";

/** What a candidate and their hiring team have said to each other. */
const route = passToBackend({ role: "candidate", path: () => ["candidate", "messages"], failure: "We couldn't open your messages. Try again." });

export { route as GET, route as POST };
