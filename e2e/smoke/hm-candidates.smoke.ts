import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support";

const LIST = "/hiring-manager-dashboard/candidates";
const result = (slug: string, score: number, more: Record<string, unknown> = {}) => ({
  id: slug, campaignAssessmentId: slug, assessment: slug, title: slug, score: `${score}%`, numericScore: score, weight: 50, assessmentStatus: "completed", passed: score >= 60, completedAt: "2026-12-10T10:00:00Z",
  metrics: { configuredThreshold: 60, insights: [{ id: `strength-${slug}`, kind: "strength", title: `Best at ${slug}`, evidence: "90/100, highest in this assessment's measured profile." }], ...more },
});
const person = (id: string, name: string, results: unknown[]) => ({
  id, name, email: `${id}@example.test`, status: "active", hmDecision: "pending", rejectionEmail: null, hiring: null, interview: null, sessionName: "Morning", assessmentStack: ["typing", "prioritisation"], results,
});
const flagged = { criticalFlagCount: 1, materialRiskFlagCount: 1, criticalFlags: [{ id: "r1", scenarioId: "SJT-1", label: "Left a caller without help", severity: "material" }] };

async function open(page: Page, baseURL: string, more?: (path: string) => unknown) {
  const campaign = {
    id: "k1", name: "Nights", role: "Call handler", status: "Live", deliveryMode: "Remote", candidateCount: 3, sessions: 1, assessmentStack: ["typing", "prioritisation"], nextMilestone: "", startDate: "", endDate: "", location: "",
    linkedAssessmentSlugs: ["typing", "prioritisation"], assessmentSessions: [],
    joinedCandidates: [
      person("p1", "Ana Able", [result("typing", 90), result("prioritisation", 80)]),
      person("p2", "Ben Below", [result("typing", 40), result("prioritisation", 70)]),
      person("p3", "Cy Checked", [result("typing", 70), { ...result("situational-judgement", 70, flagged), assessment: "prioritisation" }]),
    ],
  };
  await signIn(page.context(), baseURL, {
    role: "hiring_manager",
    read: (path) => (path.endsWith("/overview") ? { campaigns: [campaign], campaignDetails: [campaign], sessions: [], hasRecruitment: true, interviewsOn: false } : more?.(path)),
  });
  await page.goto(LIST);
  await expect(page.getByRole("rowheader", { name: /Ana Able/ })).toBeVisible();
}

test("someone's results open beside the list, with no way to decide from there", async ({ page, baseURL }) => {
  await open(page, baseURL!);
  await page.getByRole("link", { name: "Ana Able" }).click();
  const look = page.getByRole("dialog", { name: "Ana Able" });
  await expect(look).toContainText("Nothing flagged");
  await expect(look).toContainText("Best at typing");
  await expect(look).toContainText("p1@example.test");
  await expect(look.getByRole("button", { name: /Pass|Reject/ })).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`${LIST}/?$`));

  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("dialog", { name: "Ben Below" })).toContainText("Didn't pass typing");
  await expect(page.getByRole("dialog", { name: "Ben Below" }).getByRole("link", { name: "Open report" })).toHaveAttribute("href", /candidates\/p2/);
  await page.getByRole("button", { name: "Next, Cy Checked" }).click();
  await expect(page.getByRole("dialog", { name: "Cy Checked" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Cy Checked" })).toBeFocused();

  // The page behind is darkened, and clicking it closes the panel.
  await page.getByRole("link", { name: "Ana Able" }).click();
  await expect(look).toBeVisible();
  await page.mouse.click(300, 400);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`${LIST}/?$`));
});

test("on a phone a name goes straight to the report", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page, baseURL!);
  await page.getByRole("link", { name: "Ana Able" }).click();
  await expect(page).toHaveURL(/candidates\/p1/);
});

test("filters can be named, opened again, renamed and deleted, without what was typed", async ({ page, baseURL }) => {
  await open(page, baseURL!);
  await page.getByRole("button", { name: "Filter and sort" }).click();
  await page.getByRole("combobox", { name: "To check" }).click();
  await page.getByRole("option", { name: "Didn't pass an assessment" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("rowheader")).toHaveText([/Ben Below/]);
  await page.getByLabel("Find a name").fill("ben");

  await page.getByRole("button", { name: "Saved filters" }).click();
  await page.getByLabel("Save the filters you're using").fill("Below on nights");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("ben");

  await page.goto(LIST);
  await expect(page.getByRole("rowheader")).toHaveCount(3);
  await page.getByRole("button", { name: "Saved filters" }).click();
  await page.getByRole("button", { name: "Below on nights", exact: true }).click();
  await expect(page.getByRole("rowheader")).toHaveText([/Ben Below/]);

  await page.getByRole("button", { name: "Saved filter: Below on nights" }).click();
  await page.getByRole("button", { name: "Rename Below on nights" }).click();
  await page.getByLabel("New name for Below on nights").fill("To talk about");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Delete To talk about" }).click();
  await expect(page.getByRole("button", { name: "Delete To talk about" })).toHaveCount(0);
});

test("a report is ready before it's opened, and going back to it doesn't start again", async ({ page, baseURL }) => {
  let asked = 0;
  await open(page, baseURL!, (path) => {
    if (!path.endsWith("/report")) return undefined;
    asked += 1;
    return {
      sessionId: "p1", candidate: { documentId: "p1", name: "Ana Able", email: "p1@example.test" },
      campaign: { documentId: "k1", name: "Nights", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["typing"] },
      assessmentSession: null, compositeScore: 85, hmDecision: "pending", hmDecisionNote: null, hasRecruitment: true, hiring: null, interviews: null, results: [result("typing", 90)],
    };
  });
  // Passing over a name in the list doesn't load anyone's report.
  await page.getByRole("link", { name: "Ana Able" }).hover();
  await page.waitForTimeout(400);
  expect(asked).toBe(0);

  await page.getByRole("link", { name: "Ana Able" }).click();
  await page.getByRole("dialog", { name: "Ana Able" }).getByRole("link", { name: "Open report" }).hover();
  await expect.poll(() => asked).toBe(1);
  await page.waitForTimeout(300);
  await page.getByRole("dialog", { name: "Ana Able" }).getByRole("link", { name: "Open report" }).click();
  await expect(page.getByRole("heading", { name: "Ana Able", level: 1 })).toBeVisible();
  expect(asked).toBe(1);

  await page.goBack();
  await expect(page.getByRole("rowheader", { name: /Ana Able/ })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Ana Able", level: 1 })).toBeVisible();
  expect(asked).toBe(1);
});

test("the link back goes to the list they came from, however many people they've looked at", async ({ page, baseURL }) => {
  const names: Record<string, string> = { p1: "Ana Able", p2: "Ben Below", p3: "Cy Checked" };
  await open(page, baseURL!, (path) => {
    const id = path.endsWith("/report") ? path.split("/").at(-2)! : "";
    return names[id] && {
      sessionId: id, candidate: { documentId: id, name: names[id], email: `${id}@example.test` },
      campaign: { documentId: "k1", name: "Nights", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["typing"] },
      assessmentSession: null, compositeScore: 85, hmDecision: "pending", hmDecisionNote: null, hasRecruitment: true, hiring: null, interviews: null, results: [result("typing", 90)],
    };
  });
  const list = page.url();
  await page.getByRole("link", { name: "Ana Able" }).click();
  await page.getByRole("dialog", { name: "Ana Able" }).getByRole("link", { name: "Open report" }).click();
  await expect(page.getByRole("heading", { name: "Ana Able", level: 1 })).toBeVisible();
  const others = page.getByRole("navigation", { name: "Waiting for your decision" });
  for (const [step, name] of [["Next", "Ben Below"], ["Next", "Cy Checked"], ["Previous", "Ben Below"]]) {
    await others.getByRole("link", { name: `${step}, ${name}` }).click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  }
  await page.getByRole("banner").or(page.locator("main header")).getByRole("link", { name: "Candidates", exact: true }).click();
  await expect(page.getByRole("rowheader", { name: /Ana Able/ })).toBeVisible();
  expect(page.url()).toBe(list);
});

test("making the left column smaller folds its lists away, and making it bigger brings them back", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, baseURL!);
  const waiting = page.getByRole("region", { name: "Waiting for you" });
  await expect(waiting).toBeVisible();
  await page.getByRole("button", { name: "Make the menu smaller" }).click();
  await expect(waiting).toBeHidden();
  // Straight back again, part way through closing.
  await page.getByRole("button", { name: "Make the menu bigger" }).click();
  await page.getByRole("button", { name: "Make the menu smaller" }).click();
  await page.getByRole("button", { name: "Make the menu bigger" }).click();
  await expect(waiting.getByRole("link", { name: /Ana Able/ })).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-ctrl-column-moving", /./);
  await expect(waiting).toBeVisible();
});

test("the newest notes can be read beside the list, but not written", async ({ page, baseURL }) => {
  const note = (id: string, content: string) => ({ documentId: id, content, authorRole: "hiring_manager", authorName: "Harry Manager", createdAt: "2026-12-20T10:00:00Z", editedAt: null, earlier: [], canEdit: true });
  await open(page, baseURL!, (path) => {
    if (path.endsWith("/p1/notes")) return [note("n3", "Newest note"), note("n2", "The one before"), note("n1", "Oldest note")];
    if (path.endsWith("/p2/notes")) return new Error("We couldn't load the notes");
    return undefined;
  });
  await page.getByRole("link", { name: "Ana Able" }).click();
  const notes = page.getByRole("dialog").getByRole("region", { name: "Notes" });
  await expect(notes.getByRole("listitem")).toHaveText([/Newest note/, /The one before/]);
  await expect(notes).toContainText("1 more in the report.");
  await expect(notes.getByRole("textbox")).toHaveCount(0);
  await expect(notes.getByRole("button")).toHaveCount(0);

  await page.getByRole("button", { name: "Next, Ben Below" }).click();
  await expect(notes).toContainText("We couldn't load the notes");
  await expect(page.getByRole("dialog")).toContainText("p2@example.test");
  await page.getByRole("button", { name: "Next, Cy Checked" }).click();
  await expect(notes).toContainText("No notes yet.");
});
