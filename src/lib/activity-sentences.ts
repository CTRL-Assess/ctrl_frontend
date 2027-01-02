/**
 * What each thing CTRL records means, after the name of whoever did it. Every
 * activity log uses these, so add new actions here. The backend sends a code
 * and who did it, so other names come from what this person can already see:
 * `{candidate}` and `{person}`, or the words after the line.
 */
const SENTENCES: Record<string, string> = {
  "agreement.accept": "accepted the agreement with CTRL",
  "campaign.create": "created a campaign",
  "campaign.go-live": "made a campaign live",
  "campaign.update": "changed a campaign",
  "campaign.archive": "archived a campaign",
  "campaign.move": "gave a campaign to another hiring manager",
  "campaign.review": "reviewed a campaign",
  "campaign.assessment-stack.update": "changed a campaign's assessments",
  "campaign.interviews.update": "changed a campaign's interviews",
  "campaign.interview-questions.update": "changed a campaign's interview questions",
  "campaign.interview-times.add": "added interview times to a campaign",
  "campaign.interview-times.change": "changed one of a campaign's interview times",
  "campaign.interview-times.remove": "removed one of a campaign's interview times",
  "campaign.assessor.add": "added an assessor to a campaign",
  "campaign.assessor.remove": "took an assessor off a campaign",
  "campaign.helper.add": "added a helper to a campaign",
  "campaign.helper.remove": "took a helper off a campaign",
  "assessment-session.create": "created a session",
  "assessment-session.update": "changed a session",
  "candidate-assignment.create": "invited {candidate|a candidate}",
  "candidate-assignment.update": "changed {candidate|a candidate}'s details",
  "candidate-assignment.unlock": "let {candidate|a candidate} start",
  "candidate-assignment.invitation.resend": "sent {candidate|a candidate} their invitation again",
  "candidate-assignment.invitation.accept": "accepted an invitation",
  "candidate-assignment.access-code-link": "joined with an access code",
  "candidate-assignment.access-code-claim": "joined with an access code",
  "candidate-decision.create": "recorded a decision about {candidate|a candidate}",
  "candidate.hiring-step": "moved {candidate|a candidate} to another step",
  "candidate.another-go": "gave {candidate|a candidate} another go at an assessment",
  "candidate.outreach.requested": "sent {candidate|a candidate} a message",
  "candidate.rejection.requested": "emailed {candidate|a candidate} to say they weren't successful",
  "candidate.rejection.requested.retry": "tried again to email {candidate|a candidate} to say they weren't successful",
  "interview.send": "invited {candidate|a candidate} to an interview",
  "interview.cancel": "called off an interview",
  "interview.rebook": "let a candidate choose another interview time",
  "interview.allow-one": "let one assessor run an interview alone",
  "interview.questions": "changed the questions for an interview",
  "interview.assessor.add": "added an assessor to an interview",
  "interview.assessor.remove": "took an assessor off an interview",
  "interview.not-held": "said an interview didn't happen",
  "interview.no-show": "said a candidate didn't come to their interview",
  "interview.no-show.undo": "said a candidate did come to their interview after all",
  "interview.submit": "sent in the result of an interview",
  "interview.correct": "started correcting the result of an interview",
  "organization.member-access.change": "changed what {person|someone} can open",
  "organization.both-roles.allowed": "let {person|one person} be a hiring manager and see final candidates",
  "organization.seat_invitation.created": "invited a hiring manager",
  "organization.client_invitation.created": "invited someone to the account team",
  "organization.assessor_invitation.created": "invited an assessor",
  "organization.own-role.hiring-manager": "made themselves a hiring manager",
  "organization.own-role.assessor": "made themselves an assessor",
  "organization.own-role-removed.hiring-manager": "stopped being a hiring manager",
  "organization.own-role-removed.client": "left the account team",
  "organization.own-role-removed.assessor": "stopped being an assessor",
  "organization.seat_invitation.cancelled": "cancelled a hiring manager's invitation",
  "organization.client_invitation.cancelled": "cancelled an invitation to the account team",
  "organization.assessor_invitation.cancelled": "cancelled an assessor's invitation",
  "organization.seat_invitation.accepted": "joined as a hiring manager",
  "organization.client_invitation.accepted": "joined the account team",
  "organization.assessor_invitation.accepted": "joined as an assessor",
  "organization.member-removed.hiring-manager": "removed a hiring manager",
  "organization.member-removed.client": "removed someone from the account team",
  "organization.member-removed.assessor": "removed an assessor",
  "support.ticket.created": "created a support ticket",
  "support.ticket.updated": "updated a support ticket",
  "support.ticket.closed": "closed a support ticket",
};
/** Nobody at the client did these. */
const FROM_CTRL: Record<string, string> = {
  "assignment.old_record_deleted": "An old candidate record was deleted",
  "billing.auto_renew.raised": "Your contract's renewal was raised",
  "billing.seats.unbilled": "Extra seats are being checked by CTRL",
  "organization.commercial.lapse": "Your account was paused because a payment is due",
  "organization.lifecycle.changed": "CTRL changed your account's status",
  "organization.billing_access_suspended": "Your account was paused because a payment is due",
  "organization.billing_access_restored": "Your account was opened again",
  "assessment.result.evidence_rescored": "A call simulation was marked again",
  "assessment.evidence_review.decided": "CTRL checked how an assessment was marked",
};

/** How many candidates did something on one campaign that day. Nobody is named. */
export type CandidateCounts = { joined: number; finished: number };
export type ActivityLog = { actionType: string; actorUserId: string; actorDisplayName?: string; candidates?: CandidateCounts };

const people = (count: number) => `${count} candidate${count === 1 ? "" : "s"}`;
function candidateSentence({ joined, finished }: CandidateCounts) {
  const done = "finished all their assessments";
  if (!joined) return `${people(finished)} ${done}`;
  return finished ? `${people(joined)} joined and ${finished} ${done}` : `${people(joined)} joined`;
}

/** The server names people who can be named. Never show their id instead. */
export const activityActor = (log: ActivityLog) => log.candidates ? "Candidates" : log.actorDisplayName || (log.actorUserId === "system" ? "CTRL" : "Someone");

/** One thing that happened, in a sentence. */
export function activitySentence(log: ActivityLog, names: { candidate?: string; person?: string } = {}): string {
  if (log.candidates) return candidateSentence(log.candidates);
  const system = FROM_CTRL[log.actionType];
  if (system) return system;
  const who = activityActor(log);
  const sentence = SENTENCES[log.actionType];
  // Something newer than this website. Plain enough to read, and nothing is hidden.
  if (!sentence) return `${who}: ${log.actionType.replace(/[._-]+/g, " ")}`;
  return `${who} ${sentence.replace(/\{(candidate|person)\|([^}]*)\}/, (_, kind: keyof typeof names, otherwise: string) => names[kind] ?? otherwise)}`;
}
