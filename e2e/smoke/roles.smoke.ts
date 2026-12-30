import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";

/**
 * One login with several roles. The screens are the real ones; the API is made
 * up here, so nothing is saved. The page only exists in development, so these
 * are skipped anywhere else.
 */
const SCREEN = "/demo/account-roles";

const NORTH = { id: "11111111-1111-4111-8111-111111111111", portalRole: "client", organizationName: "Northshire Control" };
const SOUTH = { id: "22222222-2222-4222-8222-222222222222", portalRole: "hiring_manager", organizationName: "Southport Rescue" };
const STAFF = { id: "admin", portalRole: "admin", organizationName: null };

type Call = { path: string; body: any };
type Setup = {
  several?: boolean;
  /** Answers the switch (`/user/roles`) and the invite. Status 200 by default. */
  answer?: (call: Call) => { status?: number; body: unknown };
  rolesFail?: boolean;
};

const overview = {
  summary: {
    client: { documentId: "o1", name: NORTH.organizationName, features: null },
    seats: { limit: 1, used: 0, available: 1 },
    candidatesToPickUp: null,
    activeContract: null,
  },
  accessCodes: [
    { documentId: "s1", expiresAt: "2030-01-01T00:00:00Z", status: "available", targetRole: "hiring_manager", invitedEmail: null, seatNumber: 1, seatLabel: "Seat 1" },
  ],
  hiringManagers: [],
  portalUsers: [],
};

async function signIn(context: BrowserContext, { several = true, answer, rolesFail }: Setup = {}) {
  const calls: Call[] = [];
  let looked = 0;
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api", "").replace(/\/$/, "");
    if (request.method() === "POST") {
      const call = { path, body: request.postDataJSON() };
      calls.push(call);
      const { status = 200, body } = answer?.(call) ?? { body: { data: {} } };
      return route.fulfill({ status, json: body });
    }
    if (path === "/auth/session") {
      return route.fulfill({
        json: {
          user: {
            id: "u1", email: "olive@example.test", firstName: "Olive", lastName: "Owner",
            role: "client", roleId: NORTH.id, totpEnabled: true,
            ...(several ? { hasSeveralRoles: true, roleOrganizationName: NORTH.organizationName } : {}),
          },
          expires: "2030-01-01T00:00:00Z",
        },
      });
    }
    if (path === "/user/roles") {
      looked += 1;
      return rolesFail
        ? route.fulfill({ status: 503, json: { error: "We couldn't load your roles" } })
        : route.fulfill({ json: { data: { current: NORTH.id, roles: [STAFF, SOUTH, NORTH] } } });
    }
    if (path === "/client/dashboard") return route.fulfill({ json: { data: overview } });
    if (path === "/user/profile") return route.fulfill({ json: { id: "u1", hasCompletedEqualityMonitoring: true } });
    return route.fulfill({ json: { data: null } });
  });
  // Where a switch leads. The real page sends each role to its own home.
  await context.route((url) => url.pathname === "/dashboard", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>The new role's home</h1>" }),
  );
  return { calls, looked: () => looked };
}

async function open(page: Page) {
  const response = await page.goto(SCREEN);
  test.skip(response?.status() === 404, "Only in development");
  await page.getByRole("button", { name: "Dismiss storage notice" }).click();
}
const openMenu = (page: Page) => page.getByRole("button", { name: /Olive O\./ }).click();

test("someone with several roles can switch, and their other tabs follow", async ({ context, page }) => {
  const { calls, looked } = await signIn(context);
  await open(page);
  // The left column says which organisation and portal this is.
  await page.getByRole("button", { name: "Make the menu bigger" }).click();
  await expect(page.getByRole("paragraph").filter({ hasText: /Northshire Control\s*Client portal/ })).toBeVisible();
  const otherTab = await context.newPage();
  await otherTab.goto(SCREEN);
  await expect(otherTab.getByRole("heading", { name: "Team" })).toBeVisible();
  expect(looked(), "looked up before the menu opened").toBe(0);

  await openMenu(page);
  const roles = page.getByRole("menuitemradio");
  await expect(roles).toHaveText([/Admin portal\s*CTRL/, /Hiring manager\s*Southport Rescue/, /Client portal\s*Northshire Control/]);
  await expect(roles.nth(2)).toBeChecked();
  await roles.nth(1).click();

  await expect(page.getByText("The new role's home")).toBeVisible();
  await expect(otherTab.getByText("The new role's home")).toBeVisible();
  expect(calls).toEqual([{ path: "/user/roles", body: { roleId: SOUTH.id } }]);
});

test("choosing the role already in use changes nothing", async ({ context, page }) => {
  const { calls } = await signIn(context);
  await open(page);
  await openMenu(page);
  await page.getByRole("menuitemradio", { name: /Client portal/ }).click();
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();
  expect(calls).toEqual([]);
});

test("someone with one role sees no switcher", async ({ context, page }) => {
  const { looked } = await signIn(context, { several: false });
  await open(page);
  await openMenu(page);
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  await expect(page.getByText("Switch role")).toHaveCount(0);
  await expect(page.getByRole("menu").getByText(NORTH.organizationName)).toHaveCount(0);
  expect(looked()).toBe(0);
});

test("a role that was taken away says so, and the others still work", async ({ context, page }) => {
  const gone = "You no longer have this role. Sign in again, or switch to another role.";
  await signIn(context, {
    answer: ({ body }) =>
      body.roleId === SOUTH.id ? { status: 403, body: { error: gone } } : { body: { data: {} } },
  });
  await open(page);
  await openMenu(page);
  await page.getByRole("menuitemradio", { name: /Hiring manager/ }).click();
  await expect(page.getByRole("menu").getByRole("alert")).toHaveText(gone);
  await page.getByRole("menuitemradio", { name: /Admin portal/ }).click();
  await expect(page.getByText("The new role's home")).toBeVisible();
});

test("roles that can't be loaded don't block the rest of the menu", async ({ context, page }) => {
  await signIn(context, { rolesFail: true });
  await open(page);
  await openMenu(page);
  await expect(page.getByRole("menu").getByRole("alert")).toHaveText("We couldn't load your roles");
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
});

const invite = async (page: Page, email: string) => {
  await page.getByRole("button", { name: "Invite someone" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("checkbox", { name: "Assessment team" }).click();
  await page.getByRole("button", { name: "Send invite" }).click();
};
const conflict = (canAllow: boolean) => ({
  status: 409,
  body: { error: "One person can only be…", code: "both_roles", canAllow },
});

test("the owner can let one person be a hiring manager and see final candidates", async ({ context, page }) => {
  const { calls } = await signIn(context, {
    answer: ({ body }) =>
      body.allowBothRoles
        ? { status: 201, body: { data: { inviteAcceptUrl: "https://example.test/accept" } } }
        : conflict(true),
  });
  await open(page);
  await invite(page, "ada@example.test");
  await expect(page.getByText("ada@example.test would be a hiring manager and see final candidates.")).toBeVisible();

  // Changing the address drops the answer about the old one.
  const allow = page.getByRole("button", { name: "Allow both and send invite" });
  await page.getByLabel("Email address").fill("someone@example.test");
  await expect(allow).toHaveCount(0);
  await page.getByLabel("Email address").fill("ada@example.test");
  await page.getByRole("button", { name: "Send invite" }).click();
  await allow.click();

  await expect(page.getByText("https://example.test/accept")).toBeVisible();
  await expect(allow).toHaveCount(0);
  expect(calls.map(({ body }) => [body.email, body.allowBothRoles])).toEqual([
    ["ada@example.test", false],
    ["ada@example.test", false],
    ["ada@example.test", true],
  ]);
});

test("anyone else is told only the owner can allow it", async ({ context, page }) => {
  await signIn(context, { answer: () => conflict(false) });
  await open(page);
  await invite(page, "ada@example.test");
  await expect(page.getByText(/Only an owner can allow that\. Nothing was sent\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Allow both and send invite" })).toHaveCount(0);
});

test("an invite that fails says why next to the address", async ({ context, page }) => {
  await signIn(context, { answer: () => ({ status: 409, body: { error: "This email belongs to a candidate." } }) });
  await open(page);
  await invite(page, "cara@example.test");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("This email belongs to a candidate.");
});

test("a role this website doesn't know has to sign in again", async ({ context, page, baseURL }) => {
  const secret = process.env.NEXTAUTH_SECRET;
  test.skip(!secret, "Needs the same NEXTAUTH_SECRET as the server");
  await context.addCookies([
    {
      name: "next-auth.session-token",
      value: await encode({ secret: secret!, token: { sub: "u1", role: "something_new" } }),
      url: baseURL!,
    },
  ]);
  for (const path of ["/dashboard", "/candidate-dashboard", "/client-dashboard", "/hiring-manager-dashboard", "/admin"]) {
    await page.goto(path);
    expect(new URL(page.url()).pathname, path).toMatch(/^\/auth\/login/);
  }
  expect((await page.request.get("/api/candidate/workspace")).status()).toBe(401);
});
