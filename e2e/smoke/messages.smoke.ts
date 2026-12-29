import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn, type Answer, type Call } from "./support";

/** Candidates and their hiring teams writing to each other. Made-up people and a made-up API. */
const SUPPORT = "/hiring-manager-dashboard/support";
const message = (id: string, fromCandidate: boolean, by: string, text: string, at = "2026-12-28T10:00:00.000Z") => ({ id, fromCandidate, by, text, at });
const asked = message("m1", true, "Cara Candidate", "Can I start at 10 instead of 9?");
const row = (assignmentId: string, candidateName: string, waiting: number) => ({
  assignmentId, candidateName, campaignId: "k1", campaignTitle: "Night call handlers", waiting, lastAt: asked.at, lastFromCandidate: waiting > 0,
});

async function asManager(context: BrowserContext, page: Page, baseURL: string, change?: (call: Call) => Answer | undefined) {
  const thread = { messages: [asked], waiting: 1 };
  const changes = await signIn(context, baseURL, {
    role: "hiring_manager",
    read: (path) => {
      if (path === "/hiring-manager/overview") return { campaigns: [], campaignDetails: [], sessions: [], hasRecruitment: true, interviewsOn: false, rejectionEmailsOn: false };
      if (path === "/hiring-manager/messages") return [row("a1", "Cara Candidate", thread.waiting), row("a2", "Ola Other", 0)];
      if (path === "/hiring-manager/candidate-sessions/a1/messages") return thread;
      return undefined;
    },
    change: (call) => {
      const refused = change?.(call);
      if (refused) return refused;
      if (call.path.endsWith("/messages")) thread.messages.push(message("m2", false, "Mo Manager", call.body.text));
      thread.waiting = 0;
      return { status: 201, body: { data: { messageId: "m2", marked: 1 } } };
    },
  });
  await page.goto(SUPPORT);
  return changes;
}

/** The count beside Support, which shows even when the menu is small. */
const waitingCount = (page: Page) => page.locator(".brief-panel").first().getByRole("link", { name: "Support 1 to answer" });

test("a hiring manager sees who has written, and answers them", async ({ context, page, baseURL }) => {
  const changes = await asManager(context, page, baseURL!);
  await expect(page.locator("#main-content")).toContainText("1 candidate is waiting for your reply.");
  await expect(waitingCount(page)).toBeVisible();
  await page.getByRole("button", { name: "Make the menu bigger" }).click();
  await expect(page.getByRole("region", { name: "Waiting for you" }).getByRole("link", { name: /Messages to answer/ })).toBeVisible();
  const cara = page.getByRole("region", { name: "From candidates" }).getByRole("button", { name: /Cara Candidate/ });
  await cara.click();
  const panel = page.getByRole("dialog", { name: "Cara Candidate" });
  await expect(panel).toContainText("Can I start at 10 instead of 9?");
  await expect(panel.getByRole("button", { name: "Send reply" })).toBeDisabled();
  await panel.getByLabel("Your reply").fill("  Yes, 10 is fine.  ");
  await panel.getByRole("button", { name: "Send reply" }).click();

  await expect(panel.getByRole("list", { name: "Messages" })).toContainText("Mo Manager");
  await expect(panel.getByText("Sent.")).toBeVisible();
  await expect(panel.getByLabel("Your reply")).toHaveValue("");
  await expect(panel.getByRole("button", { name: "Doesn't need a reply" })).toHaveCount(0);
  expect(changes).toHaveLength(1);
  expect(changes[0]).toMatchObject({ path: "/hiring-manager/candidate-sessions/a1/messages", body: { text: "Yes, 10 is fine.", lastReadId: "m1" } });
  await page.keyboard.press("Escape");
  await expect(cara).toBeFocused();
  await expect(waitingCount(page)).toHaveCount(0);
});

test("a message can be marked as not needing a reply", async ({ context, page, baseURL }) => {
  const changes = await asManager(context, page, baseURL!);
  await expect(waitingCount(page)).toBeVisible();
  await page.getByRole("button", { name: /Cara Candidate/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Doesn't need a reply" }).click();
  await expect(page.getByRole("dialog").getByText("Done.")).toBeVisible();
  expect(changes).toHaveLength(1);
  expect(changes[0]).toMatchObject({ path: "/hiring-manager/candidate-sessions/a1/messages/done", body: { lastReadId: "m1" } });
  await expect(waitingCount(page)).toHaveCount(0);
});

test("a reply that couldn't be sent is kept, and sending it again can't save it twice", async ({ context, page, baseURL }) => {
  let tries = 0;
  const changes = await asManager(context, page, baseURL!, () => (++tries === 1 ? { status: 503, body: { error: "CTRL isn't answering. Try again in a minute." } } : undefined));
  await page.getByRole("button", { name: /Cara Candidate/ }).click();
  const panel = page.getByRole("dialog", { name: "Cara Candidate" });
  await panel.getByLabel("Your reply").fill("Yes, 10 is fine.");
  await panel.getByRole("button", { name: "Send reply" }).click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(panel.getByLabel("Your reply")).toHaveValue("Yes, 10 is fine.");
  // Leaving asks first, because it isn't sent.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Keep editing" }).click();
  await panel.getByRole("button", { name: "Send reply" }).click();
  await expect(panel.getByText("Sent.")).toBeVisible();
  expect(changes).toHaveLength(2);
  expect(changes[1].body.idempotencyKey).toBe(changes[0].body.idempotencyKey);
  expect(changes[0].body.idempotencyKey.length).toBeGreaterThanOrEqual(8);
});

test("if messages can't be loaded, Support says so and still works", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, { role: "hiring_manager", read: (path) => (path === "/hiring-manager/messages" ? new Error("We couldn't load your candidates' messages.") : undefined) });
  await page.goto(SUPPORT);
  await expect(page.getByRole("region", { name: "From candidates" }).getByRole("alert")).toBeVisible();
  await expect(page.getByRole("region", { name: "Quick answers" })).toBeVisible();
});

test.describe("as a candidate", () => {
  const typing = { documentId: "typing", slug: "typing", name: "Typing", status: "available", isAvailable: true, retakeAllowed: false, completedAt: null };
  const session = (location: string | null = null) => ({
    documentId: "s1", mode: location === null ? "remote" : "in_person", portalStatus: "in_progress", completion: { completed: 0, total: 1 },
    campaign: { documentId: "c1", name: "Night call handlers", jobRole: "Call handler", location: location ?? "" }, assessments: [typing],
  });

  async function open(context: BrowserContext, page: Page, baseURL: string, path: string, said: ReturnType<typeof message>[] = [], location: string | null = null) {
    const messages = [...said];
    const changes = await signIn(context, baseURL, {
      role: "candidate",
      read: (asked) =>
        asked === "/candidate/workspace" ? [session(location)]
          : asked === "/candidate/messages" ? (messages.length ? [{ assignmentId: "s1", campaignTitle: "Night call handlers", messages }] : [])
            : undefined,
      change: (call) => {
        if (call.path !== "/candidate/messages") return undefined;
        messages.push(message("m9", true, "Cara Candidate", call.body.text));
        return { status: 201, body: { data: { messageId: "m9" } } };
      },
    });
    await page.goto(path);
    return changes;
  }

  test("they write from their session, and see it in the conversation", async ({ context, page, baseURL }) => {
    const changes = await open(context, page, baseURL!, "/candidate-dashboard");
    await page.getByRole("button", { name: "Message the hiring team" }).click();
    const panel = page.getByRole("dialog", { name: "Message the hiring team" });
    await expect(panel).toContainText("Night call handlers");
    // No subject, urgency or reference number to think about.
    await expect(panel.getByRole("textbox")).toHaveCount(1);
    await expect(panel.getByRole("combobox")).toHaveCount(0);
    await panel.getByLabel("Your message").fill("Can I start at 10 instead of 9?");
    await panel.getByRole("button", { name: "Send message" }).click();
    await expect(panel.getByRole("list", { name: "Messages" })).toContainText("Can I start at 10 instead of 9?");
    await expect(panel.getByRole("list", { name: "Messages" })).toContainText("You");
    expect(changes).toHaveLength(1);
    expect(changes[0].body).toMatchObject({ assignmentId: "s1", text: "Can I start at 10 instead of 9?" });
  });

  test("Support shows the reply", async ({ context, page, baseURL }) => {
    await open(context, page, baseURL!, "/candidate-dashboard/help-support", [asked, message("m2", false, "Mo Manager", "Yes, 10 is fine.")]);
    const mine = page.getByRole("region", { name: "Your messages to the hiring team" });
    await expect(mine).toContainText("Mo Manager replied on 28 December 2026");
    await mine.getByRole("button", { name: /Night call handlers/ }).click();
    const panel = page.getByRole("dialog");
    await expect(panel).toContainText("Yes, 10 is fine.");
    await expect(panel).toContainText("Mo Manager");
  });

  test("with no address yet, the venue pop-up leads to a message they can write", async ({ context, page, baseURL }) => {
    const changes = await open(context, page, baseURL!, "/candidate-dashboard", [], "");
    await page.locator("#main-content").getByRole("button", { name: "In person" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Message the hiring team" }).click();
    const panel = page.getByRole("dialog", { name: "Message the hiring team" });
    await panel.getByLabel("Your message").click();
    await page.keyboard.type("Where is it?");
    await panel.getByRole("button", { name: "Send message" }).click();
    await expect(panel.getByRole("list", { name: "Messages" })).toContainText("Where is it?");
    expect(changes).toHaveLength(1);
    await panel.getByRole("button", { name: "Close" }).click();
    // Nothing is left over the page that would stop a click.
    await page.getByRole("button", { name: "Message the hiring team" }).click();
    await expect(panel).toBeVisible();
  });
});
