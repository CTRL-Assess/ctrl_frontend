import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn } from "./support";

/**
 * The candidate's side bar: the same navy column as the hiring manager portal,
 * with only what a candidate needs. Real pages, a made-up session and a
 * made-up API.
 */
const assessment = (slug: string, name: string, status: string) => ({ documentId: slug, slug, name, status, isAvailable: status === "available", retakeAllowed: false, completedAt: null });
const session = (id: string, assessments: ReturnType<typeof assessment>[], more: Record<string, unknown> = {}) => ({
  documentId: id, mode: "remote", portalStatus: "in_progress",
  completion: { completed: assessments.filter(({ status }) => status === "completed").length, total: assessments.length },
  campaign: { documentId: `c-${id}`, jobRole: "Call handler", startDate: `2027-01-0${id.slice(1)}T09:00:00Z` }, assessments, ...more,
});
const interview = (status: string, more: Record<string, unknown> = {}) => ({
  id: "i1", status, method: "teams", startsAt: null, endsAt: null, minutes: 45, role: "Call handler", organizationName: "Riverside Control",
  joinUrl: null, address: null, phone: null, changeRequested: false, ...more,
});

type Setup = { sessions?: ReturnType<typeof session>[]; interviews?: ReturnType<typeof interview>[] };

async function open(context: BrowserContext, page: Page, baseURL: string, { sessions = [], interviews = [] }: Setup, path = "/candidate-dashboard") {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await signIn(context, baseURL, {
    role: "candidate",
    read: (at) => (at === "/candidate/workspace" ? sessions : at === "/candidate/interviews" ? interviews : undefined),
  });
  await page.goto(path);
  return { asked, column: page.locator(".brief-panel").first() };
}

const typing = () => assessment("typing", "Typing", "available");

test("it shows the menu, the next assessment and Accessibility, and asks for nothing about hiring managers", async ({ context, page, baseURL }) => {
  const { asked, column } = await open(context, page, baseURL!, { sessions: [session("s1", [typing(), assessment("situational-judgement", "Situational judgement", "completed")])] });
  const menu = column.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link", { name: /My assessments/ })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: /My assessments/ })).toContainText("1");
  // At the foot, as in the other portals.
  await expect(menu.getByRole("link", { name: "Support" })).toHaveCount(0);
  await expect(column.getByRole("navigation", { name: "More" }).getByRole("link", { name: "Support" })).toBeInViewport();
  await expect(menu.getByRole("link", { name: "Interviews" })).toHaveCount(0);
  await expect(column.getByRole("region", { name: "Next for you" }).getByRole("link")).toHaveAttribute("href", "/candidate-dashboard?session=s1");
  await expect(column.getByRole("region", { name: "Next for you" })).toContainText("Typing");
  await expect(column.getByRole("button", { name: "Accessibility" })).toBeVisible();
  await expect(column.getByRole("button", { name: "Search" })).toHaveCount(0);
  // One session: the page is the session, so there's no list, but they can add another.
  await expect(column.getByRole("region", { name: "Your sessions" })).toHaveCount(0);
  await expect(column.getByRole("button", { name: "Add a session" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(asked.filter((path) => path.startsWith("/api/hiring-manager"))).toEqual([]);
});

test("someone with an interview to book sees Interviews, and choosing a time comes first", async ({ context, page, baseURL }) => {
  const { column } = await open(context, page, baseURL!, { sessions: [session("s1", [typing()])], interviews: [interview("to_book")] });
  await expect(column.getByRole("link", { name: "Interviews" })).toBeVisible();
  const next = column.getByRole("region", { name: "Next for you" });
  await expect(next).toContainText("Choose an interview time");
  await expect(next.getByRole("link")).toHaveAttribute("href", "/candidate-dashboard/interviews");
});

test("with several sessions, each is listed with how much is done, and opens its page", async ({ context, page, baseURL }) => {
  const { column } = await open(context, page, baseURL!, {
    sessions: [session("s1", [typing()]), session("s2", [assessment("typing", "Typing", "completed")], { portalStatus: "completed" })],
  }, "/candidate-dashboard?session=s1");
  const list = column.getByRole("region", { name: "Your sessions" });
  await expect(list.getByRole("link")).toHaveCount(2);
  await expect(list.getByRole("link", { name: /1 January 2027/ })).toContainText("0 of 1 done");
  await expect(list.getByRole("link", { name: /1 January 2027/ })).toHaveAttribute("aria-current", "true");
  await list.getByRole("link", { name: /2 January 2027/ }).click();
  await expect(page).toHaveURL(/\?session=s2$/);
  await expect(list.getByRole("link", { name: /2 January 2027/ })).toHaveAttribute("aria-current", "true");
});

test("the same role twice is told apart by when each assessment starts", async ({ context, page, baseURL }) => {
  // In a session it's the session's date. Without one it's the campaign's.
  const second = session("s2", [typing()], { sessionStartsAt: "2026-06-30T23:30:00Z", assessmentSession: { documentId: "as2", startsAt: "2026-06-30T23:30:00Z", sessionStatus: "open" } });
  const { column } = await open(context, page, baseURL!, { sessions: [session("s1", [typing()]), second] }, "/candidate-dashboard?session=s2");
  const list = column.getByRole("region", { name: "Your sessions" });
  await expect(list.getByRole("link", { name: /^Call handler.*1 January 2027/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /^Call handler.*1 July 2026/ })).toHaveAttribute("aria-current", "true");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Call handler" })).toBeVisible();
  await expect(main).toContainText("1 July 2026");
});

test("with nothing to do, there's no Next for you", async ({ context, page, baseURL }) => {
  const { column } = await open(context, page, baseURL!, { sessions: [] });
  await expect(column.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(column.getByRole("region", { name: "Next for you" })).toHaveCount(0);
});

test("adding a session from the side bar opens it", async ({ context, page, baseURL }) => {
  let sessions = [session("s1", [typing()])];
  await signIn(context, baseURL!, {
    role: "candidate",
    read: (at) => (at === "/candidate/workspace" ? sessions : undefined),
    change: (call) => {
      if (call.path !== "/candidate/applications") return undefined;
      const added = session("s2", [typing()]);
      sessions = [...sessions, added];
      return { body: { data: added } };
    },
  });
  await page.goto("/candidate-dashboard");
  await page.locator(".brief-panel").first().getByRole("button", { name: "Add a session" }).click();
  const popUp = page.getByRole("dialog", { name: "Add a session" });
  await popUp.getByLabel("Access code", { exact: true }).fill("CTRL-NEW1");
  await popUp.getByRole("button", { name: "Add session" }).click();
  await expect(popUp).toBeHidden();
  await expect(page).toHaveURL(/\?session=s2$/);
});

test("on a phone, the top bar has My assessments and Menu in words", async ({ context, page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(context, page, baseURL!, { sessions: [session("s1", [typing()])], interviews: [interview("to_book")] });
  const bar = page.locator(".brief-panel.sticky");
  await expect(bar.getByRole("link", { name: "My assessments" })).toBeVisible();
  await expect(bar.getByRole("link", { name: "Interviews" })).toBeVisible();
  await expect(bar.getByRole("link", { name: "Support" })).toHaveCount(0);
  await bar.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Support" })).toBeInViewport();
});

test("a first visit is light, like the assessments, and a choice is kept", async ({ context, page, baseURL }) => {
  await open(context, page, baseURL!, { sessions: [] });
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-portal", "candidate");
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-theme", "daylight");
  await page.evaluate(() => localStorage.setItem("ctrl-accessibility-settings", JSON.stringify({ theme: "parchment" })));
  await page.reload();
  // Candidates keep all four themes.
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-theme", "parchment");
});
