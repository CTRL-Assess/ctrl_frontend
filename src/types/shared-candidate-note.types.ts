/** What a note said before it was changed. */
export type EarlierNote = { content: string; createdAt: string };

export type SharedCandidateNote = {
  /** Its newest version, so this changes when it's edited. */
  documentId: string;
  content: string;
  authorRole: "hiring_manager" | "client";
  authorName: string;
  createdAt: string;
  /** Null if it hasn't been changed. */
  editedAt: string | null;
  /** Latest first. */
  earlier: EarlierNote[];
  /** Only for whoever wrote it. */
  canEdit: boolean;
};
