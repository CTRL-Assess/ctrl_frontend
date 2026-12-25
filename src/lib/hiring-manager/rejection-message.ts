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
  candidate: { name: string; campaign: string; role: string },
): RejectionMessage {
  const fill = (text: string) =>
    text.replace(
      /\[(Name|Campaign|Role)\]/g,
      (_match, field: string) =>
        candidate[field.toLowerCase() as keyof typeof candidate],
    );
  return { subject: fill(message.subject), body: fill(message.body) };
}
