import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support";

/** Both activity logs in plain words. Entries are made up, as the website's own API gives them (`toClientAuditLogs`). */
const event = (actionType: string, more: object = {}) => ({
  id: actionType, actorUserId: "user-id-1", actorRole: "staff", actorDisplayName: "Harry Manager", actionType, resource: "campaign", resourceId: "r1", campaignId: null, occurredAt: "2026-12-29T14:20:00Z", createdAt: "2026-12-29T14:20:00Z", resourceDisplayName: null, ...more,
});

const campaign = {
  id: "k1", name: "Nights", role: "Call handler", status: "Live", deliveryMode: "Remote", candidateCount: 1, sessions: 0, assessmentStack: ["typing"], nextMilestone: "", startDate: "", endDate: "", location: "", linkedAssessmentSlugs: ["typing"], assessmentSessions: [],
  joinedCandidates: [{ id: "a1", name: "Ana Able", email: "ana@example.test", status: "active", hmDecision: "pending", rejectionEmail: null, hiring: null, interview: null, assessmentStack: ["typing"], results: [] }],
};
async function open(page: Page, baseURL: string, role: "hiring_manager" | "client", events: object[]) {
  await signIn(page.context(), baseURL, {
    role,
    read: (path) => {
      if (path.endsWith("/audit-logs")) return events;
      if (path === "/hiring-manager/overview") return { campaigns: [campaign], campaignDetails: [campaign], sessions: [], hasRecruitment: true, interviewsOn: true };
      if (path === "/client/access") return { membershipId: "me", isOwner: true, areas: ["team", "activity_log"] };
      if (path === "/client/dashboard") return { summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: null, candidatesToPickUp: null, activeContract: null }, accessCodes: [], hiringManagers: [], portalUsers: [], assessors: [], canHaveAssessors: true };
      return undefined;
    },
  });
  await page.goto(`/${role === "client" ? "client" : "hiring-manager"}-dashboard/activity`);
  await expect(page.getByText(`Showing ${events.length} of ${events.length}`)).toBeVisible();
}

test("a hiring manager's log says who did what, to whom and on which campaign", async ({ page, baseURL }) => {
  await open(page, baseURL!, "hiring_manager", [
    event("campaign.go-live", { resourceId: "k1", campaignId: "k1" }),
    event("candidate-assignment.unlock", { resource: "candidateAssignment", resourceId: "a1", campaignId: "k1" }),
    event("candidate-assignment.create", { resource: "candidateAssignment", resourceId: "gone", campaignId: "gone" }),
    event("interview.assessor.remove", { resource: "interview", campaignId: "k1" }),
    event("organization.own-role.assessor", { resource: "organizationMembership" }),
    event("campaign.update", { resourceId: "k1", actorDisplayName: undefined }),
  ]);
  const entry = (text: string) => page.getByRole("main").getByRole("listitem").filter({ hasText: text });
  await expect(entry("Harry Manager made a campaign live")).toContainText("Nights");
  await expect(entry("Harry Manager let Ana Able start")).toContainText("Nights");
  await expect(entry("Harry Manager invited a candidate")).toBeVisible();
  await expect(entry("Harry Manager took an assessor off an interview")).toBeVisible();
  await expect(entry("Harry Manager made themselves an assessor")).toBeVisible();
  await expect(entry("Someone changed a campaign")).toBeVisible();
  await expect(page.getByText(/campaign\.go-live|on campaign|user-id-1/)).toHaveCount(0);

  await page.getByLabel("Find something").fill("nights able");
  await expect(page.getByText("Showing 1 of 6")).toBeVisible();
  await page.getByLabel("Find something").fill("");
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download as a spreadsheet" }).click();
  const text = readFileSync(await (await saving).path(), "utf8");
  expect(text).toContain("Harry Manager let Ana Able start");
  expect(text).not.toContain("user-id-1");
});

test("the Account Panel's log shows invitations, roles people gave themselves and who to ask", async ({ page, baseURL }) => {
  await open(page, baseURL!, "client", [
    event("organization.seat_invitation.created", { actorDisplayName: "Olive Owner" }),
    event("organization.client_invitation.created", { actorDisplayName: "CTRL" }),
    event("organization.assessor_invitation.created", { actorDisplayName: "Deleted user" }),
    event("organization.own-role.hiring-manager", { actorDisplayName: "Olive Owner" }),
    event("organization.own-role.assessor"),
    event("candidate-assignment.invitation.accept", { actorDisplayName: "A candidate" }),
  ]);
  for (const text of [
    "Olive Owner invited a hiring manager",
    "CTRL invited someone to the account team",
    "Deleted user invited an assessor",
    "Olive Owner made themselves a hiring manager",
    "Harry Manager made themselves an assessor",
    "A candidate accepted an invitation",
  ]) await expect(page.getByText(text, { exact: true })).toBeVisible();
});

test("a hiring manager sees what colleagues did, and candidates as one line a day", async ({ page, baseURL }) => {
  const day = (id: string, candidates: object, occurredAt: string) =>
    event("campaign.candidates.day", { id, actorUserId: "system", actorDisplayName: undefined, resourceId: "k1", campaignId: "k1", candidates, occurredAt });
  await open(page, baseURL!, "hiring_manager", [
    event("campaign.helper.add", { actorDisplayName: "Hana Helper", resourceId: "k1", campaignId: "k1" }),
    day("d1", { joined: 4, finished: 1 }, "2026-12-28T10:00:00Z"),
    day("d2", { joined: 1, finished: 0 }, "2026-12-27T10:00:00Z"),
    day("d3", { joined: 0, finished: 5 }, "2026-12-26T10:00:00Z"),
  ]);
  const entry = (text: string) => page.getByRole("main").getByRole("listitem").filter({ hasText: text });
  await expect(entry("Hana Helper added a helper to a campaign")).toContainText("Nights");
  await expect(entry("4 candidates joined and 1 finished all their assessments")).toContainText("Nights");
  await expect(entry("5 candidates finished all their assessments")).toBeVisible();
  await expect(page.getByText("1 candidate joined", { exact: true })).toBeVisible();
  await page.getByLabel("Find something").fill("candidates");
  await expect(page.getByText("Showing 2 of 4")).toBeVisible();
});

/** Everything the backend puts in these logs (recordAudit and audit_events in CTRL-BACKEND). */
const RECORDED = [
  "agreement.accept", "assessment-session.create", "assessment-session.update", "assignment.old_record_deleted",
  "assessment.evidence_review.decided", "assessment.result.evidence_rescored", "billing.auto_renew.raised", "billing.seats.unbilled",
  "campaign.archive", "campaign.assessment-stack.update", "campaign.assessor.add", "campaign.assessor.remove", "campaign.create", "campaign.go-live",
  "campaign.helper.add", "campaign.helper.remove", "campaign.interview-questions.update", "campaign.interview-times.add", "campaign.interview-times.change",
  "campaign.interview-times.remove", "campaign.interviews.update", "campaign.move", "campaign.update", "candidate-assignment.create",
  "candidate-assignment.invitation.resend", "candidate-assignment.unlock", "candidate-assignment.update", "candidate-decision.create",
  "candidate.another-go", "candidate.hiring-step", "candidate.outreach.requested", "candidate.rejection.requested", "candidate.rejection.requested.retry",
  "interview.allow-one", "interview.assessor.add", "interview.assessor.remove", "interview.cancel", "interview.correct", "interview.no-show",
  "interview.no-show.undo", "interview.not-held", "interview.questions", "interview.rebook", "interview.send", "interview.submit",
  "organization.assessor_invitation.created", "organization.both-roles.allowed", "organization.client_invitation.created", "organization.commercial.lapse",
  "organization.lifecycle.changed", "organization.member-access.change", "organization.own-role.assessor", "organization.own-role.hiring-manager",
  "organization.seat_invitation.created", "organization.seat_invitation.cancelled", "organization.seat_invitation.accepted",
  "organization.client_invitation.cancelled", "organization.client_invitation.accepted", "organization.assessor_invitation.cancelled", "organization.assessor_invitation.accepted",
  "organization.member-removed.hiring-manager", "organization.member-removed.client", "organization.member-removed.assessor",
  "organization.own-role-removed.hiring-manager", "organization.own-role-removed.client", "organization.own-role-removed.assessor",
];
for (const role of ["hiring_manager", "client"] as const) {
  test(`nothing that's recorded reads as a code to a ${role.replace("_", " ")}`, async ({ page, baseURL }) => {
    await open(page, baseURL!, role, RECORDED.map((action) => event(action)));
    const entries = page.getByRole("main").getByRole("listitem");
    await expect(entries).toHaveCount(RECORDED.length);
    for (const text of await entries.locator("p:first-child").allTextContents()) {
      // An action without its own sentence is shown as "Name: some code".
      expect(text).not.toMatch(/:|\w\.\w|[{}|_]/);
    }
  });
}
