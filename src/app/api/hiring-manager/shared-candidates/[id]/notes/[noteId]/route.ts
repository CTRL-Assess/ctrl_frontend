import { NextRequest } from "next/server";
import { handleSharedCandidateNotePut } from "@/lib/portal-shared-notes-bff";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string; noteId: string }> },
) {
  return handleSharedCandidateNotePut(request, context.params, "hiring_manager");
}
