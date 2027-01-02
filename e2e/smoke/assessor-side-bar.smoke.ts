import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn } from "./support";

/** The assessor's side bar: the same navy column as the other portals, with only what an assessor needs. */
const CAMPAIGNS = ["Night call handlers", "Day dispatchers"].map((title, index) => ({ id: `c${index + 1}`, title, jobRole: "Call handler", location: "Leeds", startDate: "2027-01-05T09:00:00Z", endDate: null }));
const inDays = (days: number, hour: number) => {
  const date = new Date(Date.now() + days * 86_400_000);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};
const interview = (id: string, candidateName: string, days: number, more = {}) => ({
  id, candidateName, status: "booked", method: "teams", startsAt: inDays(days, 10), endsAt: inDays(days, 11),
  role: "Call handler", campaignTitle: "Night call handlers", location: "Leeds", myStatus: "asked", conducting: [] as string[], waitingForMe: false, ...more,
});
const WAITING = [
  interview("i1", "Past Waiting", -4, { status: "submitted", myStatus: "conducting", waitingForMe: true }),
  interview("i2", "New One", 3),
  interview("i3", "Mine Soon", 4, { myStatus: "conducting", conducting: ["Ana Assessor", "Ben Assessor"] }),
];

async function open(context: BrowserContext, page: Page, baseURL: string, interviews: object[], path = "/assessor-dashboard") {
  const asked: string[] = [];
  const world = { interviews, failing: false };
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await context.addInitScript(() => localStorage.setItem("ctrl-portal-column", "full"));
  await signIn(context, baseURL, {
    role: "assessor",
    read: (at) => {
      if (at === "/assessor/campaigns") return CAMPAIGNS;
      if (at === "/assessor/interviews") return world.failing ? new Error("Down") : world.interviews;
      if (at.endsWith("/availability")) return { minutes: 45, gapMinutes: 15, noticeHours: 24, times: [], named: [] };
    },
  });
  await page.goto(path);
  return { asked, world, column: page.locator(".brief-panel").first() };
}

test("it shows what needs an answer, when they're free, and Support at the foot", async ({ context, page, baseURL }) => {
  const { asked, column } = await open(context, page, baseURL!, WAITING);
  const menu = column.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link")).toHaveText([/^Interviews\s*2 to answer$/]);
  await expect(menu.getByRole("link")).toHaveAttribute("aria-current", "page");
  const waiting = column.getByRole("region", { name: "Needs your answer" }).getByRole("link");
  await expect(waiting).toHaveText([/^Past Waiting.*Your view$/, /^New One/]);
  await expect(waiting.first()).toHaveAttribute("href", "/assessor-dashboard/interviews/i1");
  await expect(column.getByRole("region", { name: "When you're free" }).getByRole("link")).toHaveText(["Night call handlers", "Day dispatchers"]);
  await expect(column.getByRole("navigation", { name: "More" }).getByRole("link")).toHaveText(["Support"]);
  await expect(column.getByRole("button", { name: "Accessibility" })).toBeVisible();
  await expect(column.getByRole("button", { name: "Search" })).toHaveCount(0);
  await expect(page.getByText(/^2 need your answer\. Your next is .+ at \d\d:\d\d\. All times are UK time\.$/)).toBeVisible();
  // Staff start in the dark.
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-portal", "assessor");
  await expect(page.locator("html")).toHaveAttribute("data-ctrl-theme", "slate");
  await page.waitForLoadState("networkidle");
  expect(asked.filter((path) => /^\/api\/(hiring-manager|client|candidate)/.test(path))).toEqual([]);
});

test("one that needs an answer opens its place in the list, from any page", async ({ context, page, baseURL }) => {
  const { column } = await open(context, page, baseURL!, WAITING, "/assessor-dashboard/support");
  await expect(column.getByRole("link", { name: "Support" })).toHaveAttribute("aria-current", "page");
  await column.getByRole("link", { name: /^New One/ }).click();
  await expect(page.getByRole("listitem", { name: /^New One,/ })).toBeFocused();
});

test("each campaign opens when they're free for it", async ({ context, page, baseURL }) => {
  const { column } = await open(context, page, baseURL!, []);
  await expect(column.getByRole("region", { name: "Needs your answer" })).toHaveCount(0);
  await column.getByRole("link", { name: "Day dispatchers" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "When you're free" })).toBeVisible();
  await expect(page.getByText("For Day dispatchers.")).toBeVisible();
  await expect(column.getByRole("link", { name: "Day dispatchers" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("main").getByRole("link", { name: "Interviews" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Interviews" })).toBeVisible();
});

test("refreshing brings in a new interview, and a failure keeps what's there", async ({ context, page, baseURL }) => {
  const { column, world } = await open(context, page, baseURL!, []);
  await expect(page.getByText("No interviews booked")).toBeVisible();
  world.interviews = [interview("i2", "New One", 3)];
  await column.getByRole("button", { name: /^Refresh/ }).click();
  await expect(page.getByRole("listitem", { name: /^New One,/ })).toBeVisible();
  world.failing = true;
  await column.getByRole("button", { name: /^Refresh/ }).click();
  await expect(column.getByText("Couldn't update").last()).toBeVisible();
  await expect(page.getByRole("listitem", { name: /^New One,/ })).toBeVisible();
});

test("on a phone it's all in the menu, and nothing runs off the side", async ({ context, page, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await open(context, page, baseURL!, WAITING);
  await expect(page.getByRole("listitem", { name: /^New One,/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.getByRole("link", { name: "Support" })).toBeInViewport();
  await menu.getByRole("link", { name: "Night call handlers" }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByLabel("Date")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

for (const [theme, scheme] of [["daylight", "light"], ["slate", "dark"]]) {
  test(`the browser draws its own date icons for the ${scheme} theme`, async ({ context, page, baseURL }) => {
    await context.addInitScript((chosen) => localStorage.setItem("ctrl-accessibility-settings", JSON.stringify({ theme: chosen })), theme);
    await open(context, page, baseURL!, [], "/assessor-dashboard/campaigns/c1");
    await expect(page.getByLabel("Date")).toHaveCSS("color-scheme", scheme);
  });
}
