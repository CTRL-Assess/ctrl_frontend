import { expect, test, type Page } from "@playwright/test";
import { signIn, type Answer } from "./support";

/** An assessment that stopped, and letting the candidate take it again. */
const ATTEMPT = "11111111-1111-4111-8111-111111111111";
const go = { attemptId: ATTEMPT, at: "2026-12-28T10:00:00.000Z", by: "Mo Manager", reason: "connection" };
const call = (more: Record<string, unknown> = {}) => ({
  id: ATTEMPT, campaignAssessmentId: "call", assessment: "call-simulation", title: "Call simulation", weight: 100, score: "—", numericScore: null,
  assessmentStatus: "abandoned", stoppedReason: "network_limit", anotherGoes: [], metrics: { attemptId: ATTEMPT }, ...more,
});

async function open(page: Page, baseURL: string, result: ReturnType<typeof call>, { hmDecision = "pending", answer }: { hmDecision?: string; answer?: Answer } = {}) {
  let current = result;
  const changes = await signIn(page.context(), baseURL, {
    role: "hiring_manager",
    read: (path) => (path.endsWith("/report") ? {
      sessionId: "a1", candidate: { documentId: "u2", name: "Cara Candidate", email: "cara@example.test" },
      campaign: { documentId: "k1", name: "Nights", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["call-simulation"] },
      assessmentSession: null, compositeScore: null, hmDecision, hmDecisionNote: null, hasRecruitment: true, hiring: null, interviews: null, results: [current],
    } : undefined),
    change: () => {
      if (answer) return answer;
      current = call({ assessmentStatus: "not-started", anotherGoes: [go] });
      return { status: 201, body: { data: { given: true } } };
    },
  });
  await page.goto("/hiring-manager-dashboard/candidates/a1");
  return changes;
}
const stopped = (page: Page) => page.getByRole("region", { name: "Assessments that stopped" });

test("a hiring manager gives another go, with a reason", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, call());
  await expect(stopped(page)).toContainText("Call simulation stopped");
  await expect(stopped(page)).toContainText("Their connection dropped too many times");
  await stopped(page).getByRole("button", { name: "Give another go" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("They'll get the same questions as before.");
  await ask.getByRole("button", { name: "Give another go" }).click();
  await expect(ask.getByRole("alert")).toContainText("Choose what went wrong.");
  expect(changes).toHaveLength(0);

  await ask.getByRole("button", { name: "They lost their connection" }).click();
  await ask.getByRole("button", { name: "Give another go" }).click();
  await expect(ask).toHaveCount(0);
  expect(changes).toHaveLength(1);
  expect(changes[0]).toMatchObject({ path: "/hiring-manager/candidate-sessions/a1/another-go", body: { attemptId: ATTEMPT, reason: "connection" } });
  await expect(stopped(page)).toContainText("Mo Manager gave them another go on 28 December. They lost their connection.");
  await expect(stopped(page)).toContainText("They haven't started it again yet.");
  await expect(stopped(page).getByRole("button")).toHaveCount(0);
});

test("if it can't be given, they're told why", async ({ page, baseURL }) => {
  await open(page, baseURL!, call(), { answer: { status: 409, body: { error: "This campaign has ended" } } });
  await stopped(page).getByRole("button", { name: "Give another go" }).click();
  const ask = page.getByRole("alertdialog");
  await ask.getByRole("button", { name: "Something else" }).click();
  await ask.getByRole("button", { name: "Give another go" }).click();
  await expect(ask.getByRole("alert")).toContainText("This campaign has ended");
});

test("once they've decided, they have to change that first", async ({ page, baseURL }) => {
  await open(page, baseURL!, call(), { hmDecision: "rejected" });
  await expect(stopped(page)).toContainText("change your decision first");
  await expect(stopped(page).getByRole("button")).toHaveCount(0);
});

test("a later go still says there was one before it", async ({ page, baseURL }) => {
  const second = "22222222-2222-4222-8222-222222222222";
  await open(page, baseURL!, call({ id: second, assessmentStatus: "in-progress", stoppedReason: null, anotherGoes: [go], metrics: { attemptId: second } }));
  await expect(stopped(page)).toContainText("Mo Manager gave them another go on 28 December.");
  await expect(stopped(page)).not.toContainText("haven't started");
});

test("an assessment that didn't stop says nothing about it", async ({ page, baseURL }) => {
  await open(page, baseURL!, call({ assessmentStatus: "in-progress", stoppedReason: null }));
  await expect(page.getByRole("heading", { name: "Cara Candidate" })).toBeVisible();
  await expect(stopped(page)).toHaveCount(0);
});
