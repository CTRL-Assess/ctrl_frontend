import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support";

/** A candidate's messages, wherever the hiring manager sees their name. Made-up people and a made-up API. */
const HM = "/hiring-manager-dashboard";
const typing = { id: "typing", campaignAssessmentId: "typing", assessment: "typing", title: "Typing", weight: 100, score: "82%", numericScore: 82, assessmentStatus: "completed", passed: true, completedAt: "2026-12-10T10:00:00Z", metrics: { configuredThreshold: 60 } };
const person = (id: string, name: string) => ({
  id, name, email: `${id}@example.test`, status: "active", inviteStatus: "started", hasStartedAssessment: true, hmDecision: "pending", rejectionEmail: null, hiring: null, interview: null, sessionName: "Morning", assessmentStack: ["typing"], results: [typing],
});
const people = [person("a1", "Cara Candidate"), person("a2", "Ola Other"), person("a3", "Quinn Quiet")];
const asked = { id: "m1", fromCandidate: true, by: "Cara Candidate", text: "Can I start at 10 instead of 9?", at: "2026-12-28T10:00:00.000Z" };

async function open(page: Page, baseURL: string, path: string) {
  const session = {
    id: "s1", documentId: "s1", name: "Morning", campaign: "Nights", type: "Remote", status: "Live", date: "01 Dec 2026, 09:00", startsAt: "2026-12-01T09:00:00Z", location: "",
    candidateCount: 3, candidateLimit: 10, accessMode: "code", accessValue: "Configured securely", pendingInvites: [], candidates: people,
  };
  const campaign = {
    id: "k1", documentId: "k1", name: "Nights", role: "Call handler", status: "Live", deliveryMode: "Remote", candidateCount: 3, sessions: 1, location: "", nextMilestone: "", startDate: "", endDate: "",
    assessmentStack: ["typing"], linkedAssessmentSlugs: ["typing"], assessmentSessions: [session], joinedCandidates: people,
  };
  const thread = { messages: [asked], waiting: 1 };
  const row = (assignmentId: string, candidateName: string, waiting: number) => ({ assignmentId, candidateName, campaignId: "k1", campaignTitle: "Nights", waiting, lastAt: asked.at, lastFromCandidate: waiting > 0 });
  const changes = await signIn(page.context(), baseURL, {
    role: "hiring_manager",
    read: (request) => {
      if (request.endsWith("/overview")) return { campaigns: [campaign], campaignDetails: [campaign], sessions: [session], hasRecruitment: true, interviewsOn: false };
      if (request.endsWith("/campaigns/k1")) return campaign;
      if (request === "/hiring-manager/messages") return [row("a1", "Cara Candidate", thread.waiting), row("a2", "Ola Other", 0)];
      if (request.endsWith("/a1/messages")) return thread;
      if (request.endsWith("/report")) {
        return {
          sessionId: "a1", candidate: { documentId: "u2", name: "Cara Candidate", email: "a1@example.test" }, campaign: { documentId: "k1", name: "Nights", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["typing"] },
          assessmentSession: null, compositeScore: 82, hmDecision: "pending", hmDecisionNote: null, hasRecruitment: true, hiring: null, interviews: null, results: [typing],
        };
      }
      return undefined;
    },
    change: ({ path: to, body }) => {
      if (to.endsWith("/messages")) thread.messages.push({ id: "m2", fromCandidate: false, by: "Mo Manager", text: body.text, at: "2026-12-28T11:00:00.000Z" });
      thread.waiting = 0;
      return { status: 201, body: { data: { messageId: "m2" } } };
    },
  });
  await page.goto(`${HM}${path}`);
  return changes;
}

const toAnswer = (page: Page) => page.locator("#main-content").getByRole("button", { name: "Message to answer from Cara Candidate" });

async function answer(page: Page) {
  const panel = page.getByRole("dialog", { name: "Cara Candidate" }).filter({ hasText: "Can I start at 10 instead of 9?" });
  await expect(panel).toBeVisible();
  await panel.getByLabel("Your reply").fill("Yes, 10 is fine.");
  await panel.getByRole("button", { name: "Send reply" }).click();
  await expect(panel.getByText("Sent.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
}

for (const [where, path] of [["session", "/campaigns/k1/sessions/s1"], ["candidate list", "/candidates"], ["campaign", "/campaigns/k1?tab=candidates"], ["report", "/candidates/a1?campaignId=k1"]]) {
  test(`a message can be read and answered from the ${where}`, async ({ page, baseURL }) => {
    const changes = await open(page, baseURL!, path);
    await toAnswer(page).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: "Open their report" })).toHaveCount(where === "report" ? 0 : 1);
    await answer(page);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ path: "/hiring-manager/candidate-sessions/a1/messages", body: { text: "Yes, 10 is fine.", lastReadId: "m1" } });
    // Still there to read, but nothing is waiting.
    await expect(toAnswer(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Messages from Cara Candidate" })).toBeFocused();
  });
}

test("only people who have written have messages to open", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/candidates");
  await expect(toAnswer(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Messages from Ola Other" })).toBeVisible();
  await expect(page.getByRole("button", { name: /essages?.*Quinn Quiet/ })).toHaveCount(0);
});

test("messages open over someone's results, and closing them goes back there", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/candidates");
  await page.getByRole("link", { name: "Cara Candidate" }).click();
  const look = page.getByRole("dialog", { name: "Cara Candidate" }).filter({ hasText: "a1@example.test" });
  await look.getByRole("button", { name: "Message to answer from Cara Candidate" }).click();
  // The arrow keys move through the list, but not from behind the messages.
  await page.getByRole("dialog").last().getByRole("button", { name: "Close" }).focus();
  await page.keyboard.press("ArrowDown");
  await answer(page);
  await expect(look).toBeVisible();
  await expect(look.getByRole("button", { name: "Messages from Cara Candidate" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("dialog", { name: "Ola Other" })).toBeVisible();
});

test("on a phone, messages open straight from the list", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, baseURL!, "/candidates");
  await toAnswer(page).click();
  await answer(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
