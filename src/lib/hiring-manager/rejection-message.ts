export type RejectionMessage = { subject: string; body: string };

export type RejectionEmailResult = {
  sent: string[];
  skipped: { assignmentId: string; reason: "already_sent" | "not_rejected" }[];
};

/** The backend refuses more than this at once. */
export const MAX_REJECTION_RECIPIENTS = 100;

/**
 * What the candidate will read. The backend does the real filling in; this is
 * for the preview, so keep it the same as `fillRejectionMessage` there.
 */
export function fillRejectionMessage(
  message: RejectionMessage,
  candidate: { name: string; role: string; date: string },
): RejectionMessage {
  const fill = (text: string) =>
    text
      // No longer offered: a campaign's name is the hiring team's own.
      .replaceAll("[Campaign]", "[Role]")
      .replace(
        /\[(Name|Role|Date)\]/g,
        (_match, field: string) =>
          candidate[field.toLowerCase() as keyof typeof candidate],
      );
  return { subject: fill(message.subject), body: fill(message.body) };
}
