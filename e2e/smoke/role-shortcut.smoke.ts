import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { type Role, signIn } from "./support";

/** Someone who manages campaigns and interviews for the same client moves between the two from the side bar. */
const role = (id: string, portalRole: string, organizationId = "o1") => ({ id, portalRole, organizationId, organizationName: organizationId === "o1" ? "Northshire Control" : "Southport Rescue" });
const MANAGER = role("hm", "hiring_manager");
const ASSESSOR = role("as", "assessor");

async function open(context: BrowserContext, page: Page, baseURL: string, { as = "hiring_manager" as Role, roles = [MANAGER, ASSESSOR] as object[], interviewsOn = true, refuse = false, several = true } = {}) {
  const asked: string[] = [];
  const switched: unknown[] = [];
  await context.addInitScript(() => localStorage.setItem("ctrl-portal-column", "full"));
  await context.route((url) => url.pathname === "/dashboard", (route) => route.fulfill({ contentType: "text/html", body: "<h1>The new role's home</h1>" }));
  await signIn(context, baseURL, {
    role: as,
    user: several ? { hasSeveralRoles: true } : {},
    read: (path) => {
      asked.push(path);
      if (path === "/user/roles") return { current: as === "assessor" ? "as" : "hm", roles };
      if (path === "/hiring-manager/overview") return { campaigns: [], campaignDetails: [], sessions: [], interviewsOn };
    },
    change: ({ path, body }) => {
      if (path !== "/user/roles") return undefined;
      switched.push(body);
      return refuse ? { status: 403, body: { error: "You no longer have this role." } } : undefined;
    },
  });
  await page.goto(as === "assessor" ? "/assessor-dashboard" : "/hiring-manager-dashboard");
  return { asked, switched, menu: page.locator(".brief-panel").first().getByRole("navigation", { name: "Main" }) };
}

test("a hiring manager who assesses opens their interviews in one click, and comes back in one", async ({ context, page, baseURL }) => {
  const { menu, switched } = await open(context, page, baseURL!);
  await menu.getByRole("button", { name: "Interviews" }).click();
  await expect(page.getByText("The new role's home")).toBeVisible();
  expect(switched).toEqual([{ roleId: "as" }]);

  await context.unrouteAll();
  await context.clearCookies();
  const back = await open(context, page, baseURL!, { as: "assessor" });
  await back.menu.getByRole("button", { name: "Back to hiring" }).click();
  await expect(page.getByText("The new role's home")).toBeVisible();
  expect(back.switched).toEqual([{ roleId: "hm" }]);
});

test("it's in the phone menu too", async ({ context, page, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { switched } = await open(context, page, baseURL!);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Interviews" }).click();
  await expect(page.getByText("The new role's home")).toBeVisible();
  expect(switched).toEqual([{ roleId: "as" }]);
});

for (const [why, setup] of [
  ["they only assess for another client", { roles: [MANAGER, role("as2", "assessor", "o2")] }],
  ["their client doesn't have interviews", { interviewsOn: false }],
  ["they have one role", { roles: [MANAGER], several: false }],
] as const) {
  test(`there's no Interviews button when ${why}`, async ({ context, page, baseURL }) => {
    const { asked, menu } = await open(context, page, baseURL!, { ...setup, roles: "roles" in setup ? [...setup.roles] : undefined });
    await expect(menu.getByRole("link", { name: "Campaigns" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(menu.getByRole("button", { name: "Interviews" })).toHaveCount(0);
    expect(asked.includes("/user/roles")).toBe(!("several" in setup));
  });
}

test("a switch that's refused says why, and they stay where they are", async ({ context, page, baseURL }) => {
  const { menu } = await open(context, page, baseURL!, { refuse: true });
  await menu.getByRole("button", { name: "Interviews" }).click();
  await expect(menu.getByRole("alert")).toHaveText("You no longer have this role.");
  await expect(menu.getByRole("button", { name: "Interviews" })).toBeVisible();
});
