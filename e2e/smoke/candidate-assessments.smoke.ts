import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn, type Answer, type Call } from "./support";

/**
 * My assessments as it is before the redesign: what each state tells the
 * candidate, adding a session, the checks before an assessment opens, and the
 * links in emails. These are the real pages, signed in with a made-up session
 * and a made-up API, so nothing is saved.
 *
 * The redesign changes the wording on purpose. When it does, change the words
 * here, not what each test checks.
 */
const HOUR = 3_600_000;
const from = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const WORKSPACE = "/candidate/workspace";
const JOIN = "/candidate/applications";

type Assessment = ReturnType<typeof assessment>;
const assessment = (slug: string, name: string, status: string, more: Record<string, unknown> = {}) => ({
  documentId: slug, slug, name, status, isAvailable: status === "available", retakeAllowed: false, completedAt: null as string | null, ...more,
});
const session = (id: string, assessments: Assessment[], more: Record<string, unknown> = {}) => ({
  documentId: id, mode: "remote", portalStatus: "in_progress",
  completion: { completed: assessments.filter(({ status }) => status === "completed").length, total: assessments.length },
  campaign: { documentId: `c-${id}`, name: `Night call handlers ${id}`, jobRole: "Call handler" }, assessments, ...more,
});

type Setup = { sessions: ReturnType<typeof session>[]; change?: (call: Call) => Answer | undefined };

async function open(context: BrowserContext, page: Page, baseURL: string, setup: Setup, path = "/candidate-dashboard") {
  const now = { ...setup };
  const changes = await signIn(context, baseURL, {
    role: "candidate",
    read: (asked) => (asked === WORKSPACE ? now.sessions : undefined),
    change: (call) => setup.change?.(call),
  });
  await page.goto(path);
  return { now, changes, main: page.locator("#main-content") };
}

const start = (page: Page) => page.getByRole("button", { name: "Start assessment" });

test("an assessment that's ready says how long it takes, and Start opens the checks first", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, { sessions: [session("s1", [assessment("situational-judgement", "Situational judgement", "available")])] });
  await expect(main.getByText("Ready", { exact: true })).toBeVisible();
  await expect(main).toContainText("Estimated time:");
  // Nothing links straight to an assessment.
  await expect(main.locator('a[href*="/assessment"]')).toHaveCount(0);

  await start(page).click();
  const checks = page.getByRole("alertdialog", { name: "Situational judgement" });
  await expect(checks).toBeVisible();
  await checks.getByRole("button", { name: "Not now" }).click();
  await expect(checks).toBeHidden();
  await expect(page).toHaveURL(/\/candidate-dashboard\?session=s1$/);
});

const STATES: Array<[string, Assessment, string[]]> = [
  ["interrupted", assessment("typing", "Typing", "abandoned"), ["Interrupted", "This assessment was interrupted.", "This is locked. Contact your hiring team"]],
  ["waiting for the assessor", assessment("typing", "Typing", "locked"), ["Waiting for the assessor to unlock your session.", "The assessor needs to unlock this"]],
  ["temporarily unavailable", assessment("typing", "Typing", "unavailable"), ["Temporarily unavailable", "We've told your hiring team.", "Contact your hiring team before you start"]],
  ["being marked", assessment("typing", "Typing", "submitted"), ["Submitted, being marked…"]],
  ["submitted", assessment("typing", "Typing", "completed", { completedAt: "2026-12-01T10:00:00Z" }), ["Submitted and marked. There's nothing else to do.", "Submitted 01 Dec 2026"]],
];

for (const [name, item, words] of STATES) {
  test(`an assessment that's ${name} says so, and can't be started`, async ({ context, page, baseURL }) => {
    const { main } = await open(context, page, baseURL!, { sessions: [session("s1", [item, assessment("situational-judgement", "Situational judgement", "completed")])] });
    for (const text of words) await expect(main).toContainText(text);
    await expect(start(page)).toHaveCount(0);
  });
}

const notOpen = () => session("s1", [assessment("typing", "Typing", "not_open", { availableFrom: "2030-01-10T10:00:00Z" })]);

test("an assessment that isn't open yet says when it opens", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, { sessions: [notOpen()] });
  await expect(main).toContainText("Opens at 10 Jan 2030");
});

test("an assessment that isn't open yet can't be started", async ({ context, page, baseURL }) => {
  test.fail(true, "Today it still shows Start assessment. The redesign fixes this, and then this line comes out.");
  const { main } = await open(context, page, baseURL!, { sessions: [notOpen()] });
  // Wait for the page, so it can't pass before anything is drawn.
  await expect(main).toContainText("Opens at 10 Jan 2030", { timeout: 15_000 });
  await expect(start(page)).toHaveCount(0, { timeout: 5_000 });
});

test("an assessment they can take again says so, and still goes through the checks", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, {
    sessions: [session("s1", [assessment("typing", "Typing", "completed", { retakeAllowed: true })])],
  });
  await expect(main).toContainText("You can take it again, and your new result will replace the old one.");
  await main.getByRole("button", { name: "Take again" }).click();
  await expect(page.getByRole("alertdialog", { name: "Typing" })).toBeVisible();
});

test("when everything is submitted, they're told there's nothing else to do", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, {
    sessions: [session("s1", [assessment("typing", "Typing", "completed"), assessment("situational-judgement", "Situational judgement", "completed")], { portalStatus: "completed" })],
  });
  await expect(main).toContainText("All assessments submitted");
  await expect(main).toContainText("You don't need to do anything unless they contact you.");
  await expect(start(page)).toHaveCount(0);
});

test("an in-person session that hasn't been unlocked says when it opens, and Start waits", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, {
    sessions: [session("s1", [assessment("typing", "Typing", "available")], { mode: "in_person", portalStatus: "soft_locked", sessionStartsAt: from(2) })],
  });
  await expect(main).toContainText("Waiting for the assessor");
  await expect(main).toContainText("unlocks in");
  await expect(main.getByRole("button", { name: "Start", exact: true })).toBeDisabled();
  await expect(start(page)).toHaveCount(0);
});

test("if their assessments couldn't load, they can try again", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, { sessions: [] }, "about:blank");
  let refused = true;
  // Added after signIn's own route, so it's asked first.
  await context.route(`**/api${WORKSPACE}**`, (route) =>
    refused
      ? route.fulfill({ status: 500, json: { message: "We couldn't load your assessments. Try again shortly." } })
      : route.fallback(),
  );
  await page.goto("/candidate-dashboard");
  await expect(main).toContainText("Assessments unavailable");
  await expect(main).toContainText("We couldn't load your assessments. Try again shortly.");
  refused = false;
  await main.getByRole("button", { name: "Retry" }).click();
  await expect(main).toContainText("No sessions yet");
});

test("someone with no session adds one with their access code", async ({ context, page, baseURL }) => {
  const added = session("s1", [assessment("typing", "Typing", "available")]);
  const { now, changes, main } = await open(context, page, baseURL!, {
    sessions: [],
    change: (call) => {
      if (call.path !== JOIN) return undefined;
      if (call.body.accessCode !== "CTRL-GOOD") return { status: 400, body: { message: "That access code didn't work. Check it and try again." } };
      now.sessions = [added];
      return { body: { data: added } };
    },
  });
  await expect(main).toContainText("No sessions yet");
  const code = main.getByLabel("Session access code");
  await code.fill("ctrl-wrong");
  await main.getByRole("button", { name: "Add session" }).click();
  await expect(main.getByRole("alert")).toHaveText("That access code didn't work. Check it and try again.");

  await code.fill("CTRL-GOOD");
  await main.getByRole("button", { name: "Add session" }).click();
  await expect(main.getByRole("heading", { name: "Night call handlers s1", level: 2 })).toBeVisible();
  await expect(page).toHaveURL(/\?session=s1$/);
  expect(changes.map(({ path, body }) => [path, body.accessCode])).toEqual([[JOIN, "ctrl-wrong"], [JOIN, "CTRL-GOOD"]]);
});

test("an access code in an email link is filled in for them", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, { sessions: [] }, "/candidate-dashboard?accessCode=CTRL-9A2X");
  await expect(main.getByLabel("Session access code")).toHaveValue("CTRL-9A2X");
});

test("with several sessions, a session link opens that one", async ({ context, page, baseURL }) => {
  const sessions = [
    session("s1", [assessment("typing", "Typing", "available")]),
    session("s2", [assessment("situational-judgement", "Situational judgement", "completed")], { portalStatus: "completed" }),
  ];
  const { main } = await open(context, page, baseURL!, { sessions }, "/candidate-dashboard?session=s2");
  await expect(main.getByRole("heading", { name: "Night call handlers s2", level: 2 })).toBeVisible();
  await expect(main).toContainText("Sessions (2)");
});

test("the old My assessments address keeps the session", async ({ context, page, baseURL }) => {
  await open(context, page, baseURL!, { sessions: [session("s1", [assessment("typing", "Typing", "available")])] }, "/candidate-dashboard/my-assessments?session=s1");
  await expect(page).toHaveURL(/\/candidate-dashboard\?session=s1$/);
});

for (const path of ["/candidate-dashboard/support", "/candidate-dashboard/help-support"]) {
  test(`${path} opens Support`, async ({ context, page, baseURL }) => {
    const { main } = await open(context, page, baseURL!, { sessions: [] }, path);
    await expect(main.getByRole("heading", { level: 1, name: "Support" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  });
}

test("a score or pass mark sent by mistake isn't shown", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, {
    sessions: [session("s1", [assessment("typing", "Typing", "completed", { score: 91, passMark: 70, passed: true })], { score: 91, passMark: 70 })],
  });
  await expect(main.getByRole("heading", { name: "Night call handlers s1", level: 2 })).toBeVisible();
  await expect(main).not.toContainText("91");
  await expect(main).not.toContainText(/score|pass mark/i);
});
