import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support";

/**
 * A hiring manager tells rejected candidates the outcome. The page is the real
 * list; the API is made up here, so nothing is ever sent. The page only exists
 * in development, so this is skipped anywhere else.
 */
const LIST = "/demo/hiring-manager-candidates";
const TEMPLATE = {
  subject: "Application update: [Role]",
  body: "Dear [Name],\n\nWe will not be moving forward with your application.\n\nAssessment date: [Date].",
};

type Email = { sentAt: string; status: "sending" | "sent" | "failed" } | null;
type Candidate = {
  id: string;
  name: string;
  campaign: string;
  hmDecision: "pending" | "approved" | "rejected";
  rejectionEmail: Email;
  hiring?: { step: string; reason: null; by: string; at: string };
};

const people = (): Candidate[] => [
  { id: "c1", name: "Casey Morgan", campaign: "Call handlers", hmDecision: "rejected", rejectionEmail: null },
  { id: "c2", name: "Sam Okafor", campaign: "Call handlers", hmDecision: "rejected", rejectionEmail: null },
  { id: "c3", name: "Priya Shah", campaign: "Dispatchers", hmDecision: "rejected", rejectionEmail: null },
  { id: "c4", name: "Tom Told", campaign: "Dispatchers", hmDecision: "rejected", rejectionEmail: { sentAt: "2026-12-20T10:00:00Z", status: "sent" } },
  { id: "c5", name: "Fay Failed", campaign: "Dispatchers", hmDecision: "rejected", rejectionEmail: { sentAt: "2026-12-20T10:00:00Z", status: "failed" } },
  { id: "c6", name: "Pat Passed", campaign: "Dispatchers", hmDecision: "approved", rejectionEmail: null, hiring: { step: "passed_on", reason: null, by: "Harry", at: "2026-12-20T10:00:00Z" } },
];

const campaign = (name: string, candidates: Candidate[]) => ({
  id: name,
  name,
  role: name === "Dispatchers" ? "Dispatcher" : "Call handler",
  status: "Live",
  deliveryMode: "Remote",
  candidateCount: candidates.length,
  sessions: 1,
  assessmentStack: ["Typing"],
  nextMilestone: "",
  startDate: "",
  endDate: "",
  location: "",
  linkedAssessmentSlugs: ["typing"],
  assessmentSessions: [],
  joinedCandidates: candidates
    .filter((candidate) => candidate.campaign === name)
    .map((candidate) => ({ ...candidate, email: `${candidate.id}@example.test`, sessionName: "Morning", startsAt: "2027-01-12T09:00:00Z", results: [] })),
});

type Sent = { assignmentIds: string[]; subject: string; body: string };

/** Answers the page's requests, remembering what it was asked to send. */
async function open(page: Page, options: { failFirstSend?: boolean; skip?: string[]; off?: boolean; at?: string } = {}) {
  const candidates = people();
  const sent: Sent[] = [];
  let failNext = options.failFirstSend ?? false;
  await page.route("**/api/hiring-manager/overview", (route) =>
    route.fulfill({
      json: {
        data: {
          campaigns: [],
          sessions: [],
          rejectionEmailsOn: !options.off,
          campaignDetails: ["Call handlers", "Dispatchers"].map((name) => campaign(name, candidates)),
        },
      },
    }),
  );
  await page.route("**/api/hiring-manager/rejection-emails", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { data: TEMPLATE } });
    if (failNext) {
      failNext = false;
      return route.fulfill({ status: 503, json: { error: "We couldn't send the emails" } });
    }
    const message = route.request().postDataJSON() as Sent;
    sent.push(message);
    const skipped = message.assignmentIds.filter((id) => options.skip?.includes(id));
    const emailed = message.assignmentIds.filter((id) => !skipped.includes(id));
    for (const candidate of candidates) {
      if (emailed.includes(candidate.id)) {
        candidate.rejectionEmail = { sentAt: "2026-12-23T10:00:00Z", status: "sending" };
      }
    }
    return route.fulfill({ json: { data: { sent: emailed, skipped } } });
  });
  await page.route("**/api/hiring-manager/rejection-emails/*/retry", (route) => {
    if (failNext) {
      failNext = false;
      return route.fulfill({ status: 503, json: { error: "We couldn't send the email again" } });
    }
    const id = new URL(route.request().url()).pathname.split("/").at(-2);
    candidates.find((candidate) => candidate.id === id)!.rejectionEmail = { sentAt: "2026-12-20T10:00:00Z", status: "sending" };
    return route.fulfill({ json: { data: { queued: true } } });
  });
  const response = await page.goto(`${LIST}${options.at ?? ""}`);
  test.skip(response?.status() === 404, "The candidate list preview is off here");
  // The storage notice sits over the bottom of the page until it's closed.
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: /^Everyone/ }).click();
  await expect(page.getByRole("rowheader", { name: /Casey Morgan/ })).toBeVisible();
  return sent;
}

const panel = (page: Page) => page.getByRole("dialog");
const notice = (page: Page) => page.getByRole("region", { name: /Notifications/ });

test("a group is emailed only after the hiring manager picks them", async ({ page }) => {
  const sent = await open(page);
  await expect(page.getByText("3 rejected candidates haven't been told yet")).toBeVisible();

  await page.getByRole("button", { name: "Choose who to email" }).click();
  await expect(panel(page).getByRole("button", { name: "Email 0 people" })).toBeDisabled();
  // Only people who haven't been told are offered.
  await expect(panel(page).getByText("Tom Told")).toHaveCount(0);
  await expect(panel(page).getByText("Pat Passed")).toHaveCount(0);

  await panel(page).getByRole("checkbox", { name: "Select all 3" }).check();
  await panel(page).getByRole("checkbox", { name: /Priya Shah/ }).uncheck();
  await panel(page).getByLabel("Message").fill("Hello [Name], thank you for applying to be a [Role] on [Date].");
  await expect(panel(page).getByRole("region", { name: "Preview" })).toContainText(
    "Hello Casey Morgan, thank you for applying to be a Call handler on 12 January 2027.",
  );
  expect(sent).toHaveLength(0);

  await panel(page).getByRole("button", { name: "Email 2 people" }).click();
  // The panel closes by itself, and a small message says it worked.
  await expect(notice(page)).toContainText("Emails are on their way to 2 people.");
  await expect(panel(page)).toHaveCount(0);
  expect(sent).toEqual([
    {
      assignmentIds: ["c1", "c2"],
      subject: "Application update: [Role]",
      body: "Hello [Name], thank you for applying to be a [Role] on [Date].",
    },
  ]);

  await expect(page.getByText("1 rejected candidate hasn't been told yet")).toBeVisible();
  // They haven't gone yet, so the list doesn't say they have.
  await expect(page.getByText("Email waiting to send")).toHaveCount(2);
});

test("one candidate can be emailed from their own row, and a failed send can be retried", async ({ page }) => {
  const sent = await open(page, { failFirstSend: true });
  await page.getByRole("button", { name: "Email Casey Morgan" }).click();

  await expect(panel(page).getByRole("checkbox", { name: /Casey Morgan/ })).toBeChecked();
  await panel(page).getByLabel("Subject").fill("My own subject");
  await panel(page).getByRole("button", { name: "Email 1 person" }).click();
  await expect(panel(page).getByRole("alert")).toHaveText("We couldn't send the emails");
  await expect(panel(page).getByLabel("Subject")).toHaveValue("My own subject");

  await panel(page).getByRole("button", { name: "Email 1 person" }).click();
  await expect(notice(page)).toContainText("Emails are on their way to 1 person.");
  await expect(panel(page)).toHaveCount(0);
  expect(sent.map(({ assignmentIds }) => assignmentIds)).toEqual([["c1"]]);
});

test("it says who was skipped, and stays open if nobody could be emailed", async ({ page }) => {
  await open(page, { skip: ["c1"] });
  await page.getByRole("button", { name: "Email Casey Morgan" }).click();
  await panel(page).getByRole("button", { name: "Email 1 person" }).click();
  await expect(panel(page).getByRole("alert")).toHaveText("Nobody was emailed. They've already been told, or they're no longer rejected.");

  await panel(page).getByRole("checkbox", { name: /Sam Okafor/ }).check();
  await panel(page).getByRole("button", { name: "Email 2 people" }).click();
  await expect(notice(page)).toContainText("Emails are on their way to 1 person.");
  await expect(notice(page)).toContainText("1 person skipped.");
  await expect(panel(page)).toHaveCount(0);
});

test("the list shows who has been told", async ({ page }) => {
  await open(page);
  await expect(page.getByText("Emailed 20 Dec")).toHaveCount(1);
  await expect(page.getByText("The email didn't arrive.")).toHaveCount(1);
  await expect(page.getByText("Waiting for recruitment")).toHaveCount(1);

  await page.getByRole("button", { name: /^Rejected/ }).click();
  await page.getByRole("button", { name: "Filter and sort" }).click();
  await page.getByRole("combobox", { name: "Outcome" }).click();
  await page.getByRole("option", { name: "Rejected, not told yet" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("rowheader").getByRole("link")).toHaveText(["Casey Morgan", "Priya Shah", "Sam Okafor"]);
});

test("an email that didn't arrive can be sent again from the list", async ({ page }) => {
  await open(page, { failFirstSend: true });
  const row = page.getByRole("row", { name: /Fay Failed/ });
  const again = row.getByRole("button", { name: "Try again to email Fay Failed" });
  // Only for the one that failed.
  await expect(page.getByRole("button", { name: /Try again/ })).toHaveCount(1);

  await again.click();
  await expect(row.getByRole("alert")).toHaveText("We couldn't send the email again");
  await again.click();
  await expect(notice(page)).toContainText("We're sending Fay Failed's email again.");
  await expect(row.getByText("Email waiting to send")).toBeVisible();
  await expect(again).toHaveCount(0);
  await expect(row.getByRole("link", { name: "Fay Failed" })).toBeFocused();
});

test("nobody is offered these emails unless CTRL switches them on", async ({ page }) => {
  // An old link to who hasn't been told shows everyone instead.
  await open(page, { off: true, at: "?outcome=not_told" });
  await expect(page.getByRole("rowheader")).toHaveCount(6);
  await expect(page.getByText(/told yet/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /email|try again/i })).toHaveCount(0);
  // Anyone emailed before it was switched off still shows it.
  await expect(page.getByText("Emailed 20 Dec")).toHaveCount(1);
  await expect(page.getByText("The email didn't arrive.", { exact: true })).toHaveCount(1);

  await page.getByRole("checkbox", { name: "Select Casey Morgan" }).check();
  await expect(page.getByRole("region", { name: "Selected candidates" }).getByRole("button", { name: /email/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Filter and sort" }).click();
  await page.getByRole("combobox", { name: "Outcome" }).click();
  await expect(page.getByRole("option", { name: "Hired" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Rejected, not told yet" })).toHaveCount(0);
});

test("a decision can be changed from the report", async ({ page }) => {
  let hmDecision = "rejected";
  const decisions: string[] = [];
  await page.route("**/api/hiring-manager/candidate-sessions/c1/report**", (route) =>
    route.fulfill({
      json: {
        data: {
          sessionId: "c1",
          candidate: { documentId: "u1", name: "Casey Morgan", email: "c1@example.test" },
          campaign: { documentId: "k1", name: "Call handlers", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["typing"] },
          assessmentSession: null,
          compositeScore: 80,
          hmDecision,
          results: [
            { id: "r1", assessment: "typing", title: "Typing", score: "80%", numericScore: 80, assessmentStatus: "completed", passed: true },
          ],
        },
      },
    }),
  );
  await page.route("**/api/hiring-manager/candidate-sessions/c1/decision", (route) => {
    const { decision } = route.request().postDataJSON() as { decision: string };
    decisions.push(decision);
    hmDecision = "pending";
    return route.fulfill({ json: { data: { hmDecision } } });
  });
  const response = await page.goto(`${LIST}?report=c1`);
  test.skip(response?.status() === 404, "The candidate list preview is off here");
  await page.getByRole("button", { name: "Continue", exact: true }).click();

  const decision = page.getByRole("region", { name: "Hiring decision" });
  await expect(decision).toContainText("This doesn't email the candidate.");
  await decision.getByRole("button", { name: "Change decision" }).click();
  await expect(decision.getByRole("button", { name: "Reject" })).toBeVisible();
  await expect(decision.getByRole("button", { name: "Pass" })).toBeVisible();
  expect(decisions).toEqual(["reopen"]);
});

for (const on of [true, false]) {
  test(`the rest of the portal ${on ? "says" : "doesn't mention"} who hasn't been told when it's switched ${on ? "on" : "off"}`, async ({ context, page, baseURL }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const campaigns = [campaign("Call handlers", people())];
    await signIn(context, baseURL!, {
      role: "hiring_manager",
      read: (path) => (path.endsWith("/overview")
        ? { campaigns, campaignDetails: campaigns, sessions: [], hasRecruitment: true, interviewsOn: false, rejectionEmailsOn: on }
        : path.includes("/campaigns/") ? campaigns[0] : undefined),
    });
    const count = on ? 1 : 0;
    await page.goto("/hiring-manager-dashboard");
    // Once in the side bar, and once in the list.
    await expect(page.getByRole("link", { name: "Call handlers", exact: true })).toHaveCount(2);
    await expect(page.getByRole("link", { name: /Rejected, not told yet/ })).toHaveCount(count);
    await expect(page.getByText("Tell 2 candidates they weren't successful")).toHaveCount(count);

    await page.goto("/hiring-manager-dashboard/campaigns/Call%20handlers?tab=candidates");
    await expect(page.getByRole("heading", { level: 1, name: "Call handlers" })).toBeVisible();
    await page.getByRole("tab", { name: /Candidates/ }).or(page.getByRole("button", { name: /^Candidates/ })).first().click();
    await expect(page.getByRole("rowheader", { name: /Casey Morgan/ })).toBeVisible();
    await expect(page.getByText("2 people were rejected and haven't been told")).toHaveCount(count);
    await expect(page.getByText("Not told yet", { exact: true })).toHaveCount(on ? 2 : 0);
  });
}
