import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support";

const PERSON = "/hiring-manager-dashboard/candidates/a1";
const flag = { id: "loc", scenarioId: "Call 2", label: "Exact location not recorded", category: "Incident details" };
const result = (slug: string, title: string, score: number, more: Record<string, unknown> = {}) => ({
  id: slug, campaignAssessmentId: slug, assessment: slug, title, score: `${score}%`, numericScore: score, weight: 50, assessmentStatus: "completed", passed: score >= 60,
  metrics: {
    reportVersion: "2.0.0", competencyScores: [], configuredThreshold: 60, attemptId: "t1", resultId: "r1", revision: 1, releaseId: "v1", releaseHash: "h1",
    insights: [
      { id: "strength-pace", kind: "strength", title: "Steady pace", evidence: "90/100, highest in this assessment's measured profile." },
      { id: "explore-pressure", kind: "explore", title: "Speed under pressure", evidence: "61/100. A relative development area within this assessment; this alone is not a failed standard.", question: "How do you keep your pace?" },
    ],
    ...more,
  },
});
const unfinished = { id: "call", campaignAssessmentId: "call", assessment: "call-simulation", title: "Call simulation", weight: 50, score: "Pending", numericScore: null, assessmentStatus: "not-started" };
const report = (results: unknown[], more: Record<string, unknown> = {}) => ({
  sessionId: "a1", candidate: { documentId: "u2", name: "Cara Candidate", email: "cara@example.test" },
  campaign: { documentId: "k1", name: "Nights", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["typing", "call-simulation"] },
  assessmentSession: null, compositeScore: 65, hmDecision: "rejected", hmDecisionNote: "A private reason", hasRecruitment: true, hiring: null, interviews: null, results, ...more,
});
const both = () => [
  result("typing", "Typing", 82),
  result("call-simulation", "Call simulation", 48, { criticalErrorsCount: 1, criticalFlagCount: 1, criticalFlags: [flag] }),
];

/** Answers the report's requests, and remembers what was asked for. */
async function open(page: Page, baseURL: string, path = PERSON, current: () => unknown = () => report(both())) {
  const asked: string[] = [];
  await signIn(page.context(), baseURL, {
    role: "hiring_manager",
    read: (request) => {
      asked.push(request);
      if (request.endsWith("/evidence")) {
        const id = request.split("/").at(-2)!;
        return {
          reportVersion: "2.0.0", campaignAssessmentId: id, attemptId: "t1", resultId: "r1", revision: 1, releaseId: "v1", releaseVersion: "1.0.0", releaseHash: "h1", availability: "available",
          sections: [{ id: "s1", title: "Part 1", rows: [{ id: "q1", label: "Question 1", response: `Made-up answer for ${id}`, score: 3, maximum: 4 }] }],
        };
      }
      return request.endsWith("/report") ? current() : undefined;
    },
  });
  await page.goto(path);
  return asked;
}

test("each assessment opens in a pop-up that says what's before and after it", async ({ page, baseURL }) => {
  const asked = await open(page, baseURL!);
  const typing = page.getByRole("region", { name: "Assessments" }).getByRole("button", { name: /^Typing/ });
  await typing.click();
  const popup = page.getByRole("dialog");
  await expect(popup.getByRole("heading", { name: "Typing" })).toBeVisible();
  await expect(popup).toContainText("22 above the pass mark of 60");
  await expect(popup.getByRole("button", { name: /^Previous/ })).toHaveCount(0);
  expect(asked.filter((path) => path.endsWith("/evidence"))).toEqual([]);

  // Their answers load only when asked for, and stay open for the next assessment.
  await popup.getByRole("button", { name: "Candidate's answers" }).click();
  await expect(popup.getByText("Made-up answer for typing")).toBeVisible();
  await popup.getByRole("button", { name: "Next: Call simulation" }).click();
  await expect(popup.getByRole("heading", { name: "Call simulation" })).toBeVisible();
  await expect(popup).toContainText("12 below the pass mark of 60");
  await expect(popup.getByText("Made-up answer for call-simulation")).toBeVisible();
  await expect(popup.getByRole("button", { name: "Previous: Typing" })).toBeVisible();

  await popup.getByRole("button", { name: "Done" }).click();
  await expect(popup).toHaveCount(0);
  await typing.click();
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(typing).toBeFocused();
});

test("errors are open above the decision, and areas to develop are under it", async ({ page, baseURL }) => {
  await open(page, baseURL!);
  const errors = page.getByRole("region", { name: "Critical errors and risk flags" });
  await expect(errors.getByText("Exact location not recorded")).toBeVisible();
  await expect(errors.getByRole("button", { name: /^Typing/ })).toHaveCount(0);

  const areas = page.getByRole("region", { name: "Areas to develop" });
  await expect(areas.getByText("How do you keep your pace?")).toHaveCount(0);
  await areas.getByRole("button", { name: /^Typing/ }).click();
  await expect(areas.getByText("How do you keep your pace?")).toBeVisible();
  const order = await page.locator("#errors, #decision, #areas").evaluateAll((parts) => parts.map(({ id }) => id));
  expect(order).toEqual(["errors", "decision", "areas"]);

  await errors.getByRole("button", { name: /^See the full result/ }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Call simulation" })).toBeVisible();
});

test("the full report leaves out answers and reasons, and adds the decision only when asked", async ({ page, baseURL }) => {
  const asked = await open(page, baseURL!);
  await page.getByRole("link", { name: "View full report" }).click();
  await expect(page.getByRole("heading", { name: "Full report" })).toBeVisible();
  const paper = page.locator(".ctrl-paper");
  await expect(paper).toContainText("Cara Candidate");
  await expect(paper).toContainText("Confidential");
  await expect(paper).toContainText("Exact location not recorded");
  await expect(paper).not.toContainText(/rejected/i);
  await page.getByRole("checkbox", { name: "Add the hiring decision" }).check();
  await expect(paper).toContainText(/rejected/i);
  await expect(paper).not.toContainText("A private reason");
  expect(asked.filter((path) => path.endsWith("/evidence"))).toEqual([]);

  // The saved file is named after them. The page's own name comes back after.
  await page.evaluate(() => {
    window.print = () => {
      window.dispatchEvent(new Event("beforeprint"));
      (window as unknown as { printedAs: string }).printedAs = document.title;
      window.dispatchEvent(new Event("afterprint"));
    };
  });
  await page.getByRole("button", { name: "Export" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printedAs?: string }).printedAs)).toBe("Cara Candidate, Nights");
  await expect(page).not.toHaveTitle("Cara Candidate, Nights");
});

test("a full report that isn't complete says so", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${PERSON}/full-report`, () => report([result("typing", "Typing", 82), unfinished], { compositeScore: null, hmDecision: "pending" }));
  await expect(page.locator(".ctrl-paper")).toContainText(/not complete|isn't complete/i);
});

test("one refresh in the left column updates the page that's open", async ({ page, baseURL }) => {
  let score = 82;
  await open(page, baseURL!, PERSON, () => report([result("typing", "Typing", score), both()[1]]));
  const row = page.getByRole("region", { name: "Assessments" }).getByRole("button", { name: /^Typing/ });
  await expect(row).toContainText("82");
  score = 91;
  await page.getByRole("button", { name: /^Refresh/ }).click();
  await expect(row).toContainText("91");
});

test("someone who hasn't finished can't be decided on, and their report says so", async ({ page, baseURL }) => {
  await open(page, baseURL!, PERSON, () => report([result("typing", "Typing", 82), unfinished], { compositeScore: null, hmDecision: "pending", hmDecisionNote: null }));
  const side = page.getByRole("complementary", { name: "Errors and your decision" });
  await expect(side).toContainText("You can decide once every assessment is marked.");
  await expect(side.getByRole("button", { name: /^(Pass|Reject)/ })).toHaveCount(0);
});

test("comparing shows the four scores first, and the finer measures when asked", async ({ page, baseURL }) => {
  const people: Record<string, { name: string; typing: number; speed: number }> = { a1: { name: "Cara Candidate", typing: 82, speed: 61 }, a2: { name: "Dev Other", typing: 48, speed: 34 } };
  await signIn(page.context(), baseURL!, {
    role: "hiring_manager",
    read: (path) => {
      const id = path.split("/").at(-2)!;
      const who = path.endsWith("/report") ? people[id] : undefined;
      return who && report([result("typing", "Typing", who.typing, { wpm: who.speed })], {
        sessionId: id, candidate: { documentId: id, name: who.name, email: `${id}@example.test` }, compositeScore: who.typing, hmDecision: "pending", hmDecisionNote: null,
      });
    },
  });
  await page.goto("/hiring-manager-dashboard/candidates/compare?ids=a1,a2");
  const table = page.getByRole("table", { name: /Candidate comparison/ });
  await expect(table.getByRole("columnheader", { name: /Cara Candidate/ })).toBeVisible();
  await expect(table).toContainText("Below the pass mark of 60");
  await expect(table.getByText("61", { exact: false })).toHaveCount(0);
  await table.getByRole("button", { name: "Show detail for Typing" }).click();
  await expect(table.getByText(/^61/)).toBeVisible();
  await expect(table.getByText(/^34/)).toBeVisible();
});
