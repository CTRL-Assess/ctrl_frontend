import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn, type Call } from "./support";

/**
 * What the review of the candidate portal redesign found: things a candidate
 * could get stuck on. Real pages, a made-up session and a made-up API.
 */
const HOUR = 3_600_000;
const from = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const WORKSPACE = "/candidate/workspace";

const assessment = (slug: string, name: string, status: string) => ({ documentId: slug, slug, name, status, isAvailable: status === "available", retakeAllowed: false, completedAt: null });
const typing = (status = "available") => assessment("typing", "Typing", status);
const session = (id: string, assessments: ReturnType<typeof assessment>[], more: Record<string, unknown> = {}) => ({
  documentId: id, mode: "remote", portalStatus: "in_progress",
  completion: { completed: 0, total: assessments.length },
  campaign: { documentId: `c-${id}`, name: `Night call handlers ${id}`, jobRole: "Call handler" }, assessments, ...more,
});
/** What the server sends about the session itself, not just the candidate's place in it. */
const about = (sessionStatus: string, startsAt: string) => ({ sessionStatus, sessionStartsAt: startsAt, assessmentSession: { documentId: "as1", name: "Morning", startsAt, sessionStatus } });

async function open(context: BrowserContext, page: Page, baseURL: string, sessions: ReturnType<typeof session>[], path = "/candidate-dashboard") {
  // Support messages have their own address, so they're kept here.
  const changes: Call[] = [];
  await signIn(context, baseURL, {
    role: "candidate",
    read: (asked) => (asked === WORKSPACE ? sessions : undefined),
    change: (call) => {
      if (["/support-tickets", "/candidate/messages"].includes(call.path)) changes.push(call);
      return undefined;
    },
  });
  await page.goto(path);
  return { changes, main: page.locator("#main-content") };
}

test.describe("in a short window on a big screen", () => {
  test.use({ viewport: { width: 1280, height: 600 }, screen: { width: 1920, height: 1080 } });

  test("Start is still there, because the assessment opens in fullscreen", async ({ context, page, baseURL }) => {
    const { main } = await open(context, page, baseURL!, [session("s1", [typing()])]);
    await main.getByRole("button", { name: "Start assessment" }).click();
    await expect(page.getByRole("alertdialog", { name: "Typing" })).toBeVisible();
  });

  test("the whole message form can be reached", async ({ context, page, baseURL }) => {
    const { main } = await open(context, page, baseURL!, [session("s1", [typing()])]);
    await main.getByRole("button", { name: "Message the hiring team" }).click();
    const send = page.getByRole("dialog").getByRole("button", { name: "Send message" });
    await send.scrollIntoViewIfNeeded();
    await expect(send).toBeInViewport({ ratio: 1 });
  });
});

test("a screen too small for an assessment says they need a computer", async ({ context, page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const { main } = await open(context, page, baseURL!, [session("s1", [typing()])]);
  await expect(main).toContainText("You'll need a laptop or desktop computer.");
  await expect(main.getByRole("button", { name: /^Start/ })).toHaveCount(0);
});

test("an assessment they've started can be carried on, through the checks", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, [session("s1", [typing("in_progress"), assessment("situational-judgement", "Situational judgement", "available")])]);
  await expect(main).toContainText("Carry on: Typing");
  await expect(main).not.toContainText("It isn't working at the moment");
  // The side bar sends them to it too.
  await expect(page.locator(".brief-panel").first().getByRole("region", { name: "Next for you" })).toContainText("Typing");
  await main.getByRole("button", { name: "Carry on" }).click();
  await expect(page.getByRole("alertdialog", { name: "Typing" })).toBeVisible();
});

test("if their assessments can't load, the error stays when the page checks again by itself", async ({ context, page, baseURL }) => {
  await page.clock.install();
  const { main } = await open(context, page, baseURL!, [], "about:blank");
  let asked = 0;
  await context.route(`**/api${WORKSPACE}**`, (route) => {
    asked += 1;
    return route.fulfill({ status: 500, json: { message: "We couldn't load your assessments. Try again shortly." } });
  });
  await page.goto("/candidate-dashboard");
  await expect(main).toContainText("We couldn't load your assessments");
  const before = asked;
  await expect(async () => {
    await page.clock.runFor(65_000);
    expect(asked).toBeGreaterThan(before);
  }).toPass();
  await page.clock.runFor(5_000);
  await expect(main).toContainText("We couldn't load your assessments");
  await expect(main).not.toContainText("Enter your access code");
});

test("asking for an adjustment only asks what they need", async ({ context, page, baseURL }) => {
  const { changes } = await open(context, page, baseURL!, [session("s1", [typing()])], "/candidate-dashboard/support?action=reasonable-adjustment");
  const form = page.getByRole("dialog", { name: "Ask for an adjustment" });
  await expect(form.getByRole("textbox")).toHaveCount(1);
  await expect(form.getByLabel("What you need")).toHaveValue("");
  await form.getByRole("button", { name: "Send", exact: true }).click();
  await expect(form.getByText("Tell us what you need.")).toBeVisible();
  expect(changes).toEqual([]);
  await form.getByLabel("What you need").fill("I need 25% extra time, please.");
  await form.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => changes.length).toBe(1);
  expect(changes[0].body).toMatchObject({ category: "reasonable_adjustment", subject: "Reasonable adjustment request", description: "I need 25% extra time, please." });
  // Closing it takes the request out of the address, so a refresh doesn't open it again.
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL(/\/candidate-dashboard\/support$/);
});

test("telling CTRL something's wrong doesn't ask how urgent it is", async ({ context, page, baseURL }) => {
  const { changes, main } = await open(context, page, baseURL!, [session("s1", [typing()])], "/candidate-dashboard/support?action=new-ticket");
  const form = page.getByRole("dialog", { name: "Tell us what's wrong" });
  await expect(form).not.toContainText(/urgent|ticket/i);
  await expect(form.getByRole("button", { name: /Reasonable adjustment|Suggest an improvement/ })).toHaveCount(0);
  await form.getByRole("button", { name: "Problem with an assessment" }).click();
  await form.getByLabel("Subject").fill("The page froze");
  await form.getByLabel("What happened").fill("It froze when I pressed Next.");
  await form.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => changes.length).toBe(1);
  expect(changes[0].body).toMatchObject({ category: "assessment_issue", subject: "The page froze" });
  expect(changes[0].body).not.toHaveProperty("priority");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(main.getByRole("region", { name: "What you've sent CTRL" })).toContainText("Nothing yet");
});

test("common questions open their answers on the page", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, [session("s1", [typing()])], "/candidate-dashboard/support");
  const answer = main.getByText("Ask the hiring team who invited you.");
  await expect(answer).toBeHidden();
  await main.getByText("What if I've lost my access code?").click();
  await expect(answer).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("an online session that hasn't started says when, and doesn't mention a room", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, [session("s1", [typing("not_open")], { portalStatus: "awaiting_assessment", ...about("scheduled", from(48)) })]);
  await expect(main).toContainText(/Opens on .* UK time/);
  await expect(main).toContainText("You can start your assessments then.");
  await expect(main).not.toContainText(/in the room|unlock/);
  await expect(main).not.toContainText("Opens soon");
});

test("an online session that isn't unlocked yet says the hiring team will do it", async ({ context, page, baseURL }) => {
  const { main } = await open(context, page, baseURL!, [session("s1", [typing("locked")], { portalStatus: "soft_locked", ...about("active", from(-1)) })]);
  await expect(main).toContainText("Waiting for your hiring team");
  await expect(main).not.toContainText("in the room");
});

for (const [status, title] of [["closed", "This session has closed"], ["cancelled", "This session was cancelled"]]) {
  test(`a ${status} session says so, and doesn't tell them to wait`, async ({ context, page, baseURL }) => {
    const { main } = await open(context, page, baseURL!, [
      session("s1", [typing("in_progress"), assessment("situational-judgement", "Situational judgement", "locked")], { mode: "in_person", portalStatus: "soft_locked", ...about(status, from(-24)) }),
    ]);
    await expect(main).toContainText(title);
    await expect(main).toContainText("Not submitted");
    await expect(main).not.toContainText("in the room");
    await expect(main).not.toContainText("Ask for an adjustment");
    await expect(page.locator(".brief-panel").first().getByRole("link", { name: /^My assessments/ })).not.toContainText("2");
    await expect(main.getByRole("button", { name: /^(Start|Carry on)/ })).toHaveCount(0);
    await expect(page.locator(".brief-panel").first().getByRole("region", { name: "Next for you" })).toHaveCount(0);
  });
}

test("a message is about the session they're looking at", async ({ context, page, baseURL }) => {
  const { changes, main } = await open(context, page, baseURL!, [session("s1", [typing()]), session("s2", [typing()])], "/candidate-dashboard?session=s1");
  await expect(main).toContainText("Night call handlers s1");
  await page.locator(".brief-panel").first().getByRole("link", { name: /Night call handlers s2/ }).click();
  await expect(main).toContainText("Night call handlers s2");
  await main.getByRole("button", { name: "Message the hiring team" }).click();
  const form = page.getByRole("dialog");
  await expect(form).toContainText("Night call handlers s2");
  await form.getByLabel("Your message").fill("Can I start a little later?");
  await form.getByRole("button", { name: "Send message" }).click();
  await expect.poll(() => changes.length).toBe(1);
  expect(changes[0].body.assignmentId).toBe("s2");
});

test("with several sessions, Support asks which one the message is about", async ({ context, page, baseURL }) => {
  const { changes, main } = await open(context, page, baseURL!, [session("s1", [typing()]), session("s2", [typing()])], "/candidate-dashboard/support");
  await main.getByLabel("Which session?").selectOption({ label: "Night call handlers s2" });
  await main.getByRole("button", { name: "Message the hiring team" }).click();
  const form = page.getByRole("dialog");
  await expect(form).toContainText("Night call handlers s2");
  await form.getByLabel("Your message").fill("Can I start a little later?");
  await form.getByRole("button", { name: "Send message" }).click();
  await expect.poll(() => changes.length).toBe(1);
  expect(changes[0].body.assignmentId).toBe("s2");
});

test("the portal is light on a first visit, even after the sign-in page, and so is their profile", async ({ context, page, baseURL }) => {
  await page.goto("/auth/login");
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-theme", /.+/);
  await open(context, page, baseURL!, [session("s1", [typing()])]);
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-portal", "candidate");
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-theme", "daylight");
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/profile$/);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-theme", "daylight");
});
