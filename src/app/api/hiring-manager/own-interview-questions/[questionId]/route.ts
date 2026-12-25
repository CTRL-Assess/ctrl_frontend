import { passToBackend } from "@/lib/interviews/bff";

/** Deletes a question the hiring manager wrote from their saved ones. */
export const DELETE = passToBackend<{ questionId: string }>({
  role: "hiring_manager",
  path: ({ questionId }) => ["own-interview-questions", questionId],
  failure: "The question could not be deleted",
});
