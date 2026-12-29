import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { containsHtmlMarkup, sanitisePlainText } from "@/lib/security/input-sanitization";
import { recruitmentIdempotencyKey } from "@/lib/firebase-recruitment-api";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import type { SharedCandidateNote } from "@/types/shared-candidate-note.types";

export type PortalSharedNotesRole = "client" | "hiring_manager";

/** What a deletion request leaves in place of someone's words. */
const ERASED = "[erased]";

export async function handleSharedCandidateNotesGet(
  _request: NextRequest,
  params: Promise<{ id: string }>,
  role: PortalSharedNotesRole,
) {
  try {
    const { recruitment, context: actor } = await requireFirebaseRecruitmentSession(role);
    const { id } = await params;
    const detail = await recruitment.getAssignment(id);
    const data = detail.notes.map((note): SharedCandidateNote => ({
      documentId: note.id,
      content: note.content,
      authorRole: note.actorPortalRole === "client" ? "client" : "hiring_manager",
      authorName: note.actorName,
      createdAt: note.createdAt,
      editedAt: note.editedAt ?? null,
      earlier: note.earlier ?? [],
      canEdit: note.actorUserId === actor.userId && note.content !== ERASED,
    }));
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the notes");
  }
}

/** Checks what someone wrote before it's saved. Gives back a response if it can't be. */
async function readNote(request: NextRequest, role: PortalSharedNotesRole) {
  const crossOriginResponse = rejectMutatingCrossOrigin(request);
  if (crossOriginResponse) return crossOriginResponse;

  const { session, context: actor, recruitment } = await requireFirebaseRecruitmentSession(role);
  const rateLimited = await rejectRateLimitedMutation(request, {
    scope: role === "client" ? "client:candidate-note:create" : "hm:candidate-note:create",
    actorId: session.user.id,
    limit: 20,
  });
  if (rateLimited) return rateLimited;

  const body = (await request.json().catch(() => ({}))) as { content?: string };
  if (containsHtmlMarkup(body.content)) {
    return NextResponse.json({ error: "Notes must be plain text" }, { status: 400 });
  }
  const content = sanitisePlainText(body.content, { maxLength: 2_000, allowNewlines: true });
  if (!content) {
    return NextResponse.json({ error: "Write something first" }, { status: 400 });
  }
  return { actor, recruitment, content };
}

export async function handleSharedCandidateNotesPost(
  request: NextRequest,
  params: Promise<{ id: string }>,
  role: PortalSharedNotesRole,
) {
  try {
    const written = await readNote(request, role);
    if (written instanceof Response) return written;
    const { actor, recruitment, content } = written;
    const { id } = await params;

    const result = await recruitment.addNote(id, {
      visibility: "organization",
      content,
      idempotencyKey: recruitmentIdempotencyKey(
        "candidate-assignment:note",
        actor.userId,
        { id, content },
      ),
    });
    const data: SharedCandidateNote = {
      documentId: result.noteId,
      content,
      authorRole: role,
      authorName: actor.displayName ?? "You",
      createdAt: new Date().toISOString(),
      editedAt: null,
      earlier: [],
      canEdit: true,
    };
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't save the note");
  }
}

/** Corrects someone's own note. What it said before is kept. */
export async function handleSharedCandidateNotePut(
  request: NextRequest,
  params: Promise<{ id: string; noteId: string }>,
  role: PortalSharedNotesRole,
) {
  try {
    const written = await readNote(request, role);
    if (written instanceof Response) return written;
    const { recruitment, content } = written;
    const { id, noteId } = await params;
    const edited = await recruitment.editNote(id, noteId, { content });
    return NextResponse.json({
      data: { documentId: edited.noteId, content, editedAt: edited.editedAt },
    });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't save the note");
  }
}
