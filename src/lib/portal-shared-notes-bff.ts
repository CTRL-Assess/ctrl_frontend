import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { containsHtmlMarkup, sanitisePlainText } from "@/lib/security/input-sanitization";
import { recruitmentIdempotencyKey } from "@/lib/firebase-recruitment-api";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";

export type PortalSharedNotesRole = "client" | "hiring_manager";

export async function handleSharedCandidateNotesGet(
  _request: NextRequest,
  params: Promise<{ id: string }>,
  role: PortalSharedNotesRole,
) {
  try {
    const { recruitment } = await requireFirebaseRecruitmentSession(role);
    const { id } = await params;
    const detail = await recruitment.getAssignment(id);
    const data = detail.notes.map((note) => ({
      documentId: note.id,
      content: note.content,
      authorRole:
        note.actorPortalRole === "client" ? "client" : "hiring_manager",
      visibility:
        note.visibility === "internal"
          ? "client_only"
          : "hiring_manager_and_client",
      createdAt: note.createdAt,
      authorName: note.actorName,
      canDelete: false,
    }));
    return NextResponse.json({ data });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the notes");
  }
}

export async function handleSharedCandidateNotesPost(
  request: NextRequest,
  params: Promise<{ id: string }>,
  role: PortalSharedNotesRole,
) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { session, context: actor, recruitment } =
      await requireFirebaseRecruitmentSession(role);
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: role === "client" ? "client:candidate-note:create" : "hm:candidate-note:create",
      actorId: session.user.id,
      limit: 20,
    });
    if (rateLimited) return rateLimited;

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { content?: string };
    if (containsHtmlMarkup(body.content)) {
      return NextResponse.json({ error: "Notes must be plain text" }, { status: 400 });
    }
    const content = sanitisePlainText(body.content, { maxLength: 2_000, allowNewlines: true });

    if (!content) {
      return NextResponse.json({ error: "content is required" }, { status: 400 });
    }

    const result = await recruitment.addNote(id, {
      visibility: "organization",
      content,
      idempotencyKey: recruitmentIdempotencyKey(
        "candidate-assignment:note",
        actor.userId,
        { id, content },
      ),
    });
    const data = {
      documentId: result.noteId,
      content,
      authorRole: role,
      visibility: "hiring_manager_and_client",
      authorName: actor.displayName,
      createdAt: new Date().toISOString(),
      canDelete: false,
    };
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't save the note");
  }
}
