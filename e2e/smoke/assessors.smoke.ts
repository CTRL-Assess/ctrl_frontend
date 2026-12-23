import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";

/**
 * Assessors: their own portal, and where hiring managers and clients manage
 * them. These are the real pages, signed in with a made-up session. The API is
 * made up here, so nothing is saved, and what the backend refuses is tested in
 * the backend.
 */
type Role = "assessor" | "hiring_manager" | "client";
type Call = { method: string; path: string; body: any };
type Answer = { status?: number; body?: unknown };
type Setup = {
  role: Role;
  read: (path: string) => unknown;
  change?: (call: Call) => Answer | undefined;
};

async function signIn(context: BrowserContext, baseURL: string, { role, read, change }: Setup) {
  const secret = process.env.NEXTAUTH_SECRET;
  test.skip(!secret, "Needs the same NEXTAUTH_SECRET as the server");
  await context.addCookies([
    {
      name: "next-auth.session-token",
      value: await encode({ secret: secret!, token: { sub: "u1", role, totpEnabled: true, lastActivity: Math.floor(Date.now() / 1000) } }),
      url: baseURL,
    },
  ]);
  const changes: Call[] = [];
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api", "").replace(/\/$/, "");
    if (request.method() !== "GET") {
      const call = { method: request.method(), path, body: request.postData() ? request.postDataJSON() : null };
      const { status = 200, body = { data: {} } } = change?.(call) ?? {};
      if (/^\/(client|hiring-manager)\//.test(path)) changes.push(call);
      return route.fulfill({ status, json: body });
    }
    if (path === "/auth/session") {
      return route.fulfill({ json: { user: { id: "u1", email: "me@example.test", role, totpEnabled: true }, expires: "2030-01-01T00:00:00Z" } });
    }
    if (path === "/user/profile") return route.fulfill({ json: { id: "u1", hasCompletedEqualityMonitoring: true } });
    const answer = read(path);
    if (answer instanceof Error) return route.fulfill({ status: 403, json: { error: answer.message } });
    return route.fulfill({ json: { data: answer ?? [] } });
  });
  await context.addInitScript(() => localStorage.setItem("ctrl-storage-notice-dismissed-at", new Date().toISOString()));
  return changes;
}

const NIGHTS = { id: "c1", title: "Night call handlers", jobRole: "Call handler", location: "Leeds", startDate: "2027-01-05T09:00:00Z", endDate: "2027-02-05T17:00:00Z" };
const DAYS = { id: "c2", title: "Day call handlers", jobRole: "Call handler", location: null, startDate: "2027-01-05T09:00:00Z", endDate: null };

test.describe("the assessor's portal", () => {
  const campaigns = (page: Page) => page.getByRole("list", { name: "Your campaigns" }).getByRole("listitem");

  test("shows their campaigns, and nothing from the other portals", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, { role: "assessor", read: (path) => (path === "/assessor/campaigns" ? [NIGHTS, DAYS] : undefined) });
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/assessor-dashboard\/?$/);
    await expect(campaigns(page)).toHaveText([
      /Night call handlersCall handler · Leeds · 05 Jan 2027 to 05 Feb 2027/,
      /Day call handlersCall handler · From 05 Jan 2027/,
    ]);
    await expect(page.locator('[data-sidebar="menu"]').getByRole("link")).toHaveText(["Interviews", "Support"]);
    for (const path of ["/hiring-manager-dashboard", "/client-dashboard", "/admin", "/candidate-dashboard/"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/assessor-dashboard\/?$/);
    }
  });

  test("has its own support page", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, { role: "assessor", read: () => undefined });
    await page.goto("/assessor-dashboard/support");
    await expect(page.getByRole("heading", { level: 1, name: "Support" })).toBeVisible();
    await expect(page.getByText("No support tickets yet")).toBeVisible();
  });

  test("says so when there's nothing to show, or when it can't load", async ({ context, page, baseURL }) => {
    let problem: Error | undefined = new Error("Interviews aren't switched on for this client");
    await signIn(context, baseURL!, { role: "assessor", read: () => problem });
    await page.goto("/assessor-dashboard");
    await expect(page.getByText("Interviews aren't switched on for this client")).toBeVisible();
    problem = undefined;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("You're not on any campaigns")).toBeVisible();
  });

  for (const [role, home] of [["hiring_manager", "/hiring-manager-dashboard"], ["client", "/client-dashboard"]] as const) {
    test(`isn't open to someone using their ${role} role`, async ({ context, page, baseURL }) => {
      await signIn(context, baseURL!, { role, read: () => undefined });
      await page.goto("/assessor-dashboard");
      await expect(page).toHaveURL(new RegExp(`${home}/?$`));
    });
  }
});

test.describe("a campaign's assessors", () => {
  type Assessor = { id: string; name: string | null; email: string; status: "active" | "invited" | "expired" };
  const ANA: Assessor = { id: "a1", name: "Ana Assessor", email: "ana@example.test", status: "active" };
  const INA: Assessor = { id: "a2", name: null, email: "ina@example.test", status: "invited" };
  const EXA: Assessor = { id: "a3", name: null, email: "exa@example.test", status: "expired" };

  async function openCampaign(
    context: BrowserContext,
    page: Page,
    baseURL: string,
    { assessors = [] as Assessor[] | null, access = "owner", status = "Live", change = (() => undefined) as Setup["change"] } = {},
  ) {
    const campaign = {
      id: "c1", documentId: "c1", name: "Night call handlers", role: "Call handler", status,
      deliveryMode: "In-person", candidateCount: 0, sessions: 0, assessmentStack: [], nextMilestone: "Create a session",
      startDate: "05 Jan 2027, 09:00", endDate: "No end date", location: "Leeds", linkedAssessmentSlugs: [],
      assessmentSessions: [], joinedCandidates: [], access,
    };
    // Answered from here each time, so a test can change who's on it.
    const current = { assessors };
    const changes = await signIn(context, baseURL, {
      role: "hiring_manager",
      read: (path) => {
        if (path.endsWith("/team")) {
          return {
            access, owner: { membershipId: "h1", name: "Harry", email: "harry@example.test" }, helpers: [], available: [],
            interviews: current.assessors && { assessors: current.assessors, available: [{ name: "Bo Known", email: "bo@example.test" }] },
          };
        }
        if (path.endsWith("/overview")) return { campaigns: [campaign], campaignDetails: [campaign], sessions: [] };
        if (path.endsWith("/campaigns/c1")) return campaign;
      },
      change,
    });
    await page.goto("/hiring-manager-dashboard/campaigns/c1");
    await expect(page.getByRole("list", { name: "People on this campaign" })).toBeVisible();
    return { current, changes };
  }
  const people = (page: Page) => page.getByRole("list", { name: "Assessors on this campaign" }).getByRole("listitem");
  const add = async (page: Page, email: string) => {
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Add assessor" }).click();
  };
  const POST = { method: "POST", path: "/hiring-manager/campaigns/c1/assessors" };

  test("don't show until CTRL switches interviews on", async ({ context, page, baseURL }) => {
    await openCampaign(context, page, baseURL!, { assessors: null });
    await expect(page.getByRole("heading", { name: "Assessors" })).toHaveCount(0);
  });

  test("are added by email, and each result is explained", async ({ context, page, baseURL }) => {
    const answers: Record<string, unknown> = {
      "ina@example.test": { outcome: "invited", changed: true, inviteAcceptUrl: "https://example.test/accept" },
      "bo@example.test": { outcome: "added", changed: true, inviteAcceptUrl: null },
      "exa@example.test": { outcome: "invited", changed: true, inviteAcceptUrl: null },
      "ana@example.test": { outcome: "added", changed: false, inviteAcceptUrl: null },
    };
    const { current, changes } = await openCampaign(context, page, baseURL!, {
      change: ({ body }) => {
        if (body.email === "ina@example.test") current.assessors = [INA];
        return { body: { data: answers[body.email] } };
      },
    });
    await expect(page.getByText("Nobody interviews for this campaign yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add assessor" })).toBeDisabled();
    await expect(page.locator("datalist option")).toHaveAttribute("value", "bo@example.test");

    await add(page, " Ina@Example.test ");
    await expect(page.getByText("https://example.test/accept")).toBeVisible();
    await expect(people(page)).toHaveText([/ina@example\.test\s*Invited/]);
    await expect(page.getByLabel("Email address")).toHaveValue("");

    await add(page, "bo@example.test");
    await expect(page.getByText("They aren't emailed about it, so let them know.")).toBeVisible();
    await expect(page.getByText("https://example.test/accept")).toHaveCount(0);
    await add(page, "exa@example.test");
    await expect(page.getByText("It now covers this campaign too.")).toBeVisible();
    await add(page, "ana@example.test");
    await expect(page.getByText("ana@example.test is already on this campaign.")).toBeVisible();
    expect(changes[0]).toEqual({ ...POST, body: { email: "ina@example.test" } });
  });

  test("can be invited again once an invitation has run out, and taken off", async ({ context, page, baseURL }) => {
    const { current, changes } = await openCampaign(context, page, baseURL!, {
      access: "helper",
      assessors: [ANA, INA, EXA],
      change: ({ method }) => {
        if (method === "DELETE") current.assessors = [INA, EXA];
        return { body: { data: { outcome: "invited", changed: true, inviteAcceptUrl: "https://example.test/new" } } };
      },
    });
    await expect(people(page)).toHaveText([/Ana Assessor\s*ana@/, /ina@.*Invited/, /exa@.*Invitation expired/]);
    await expect(page.getByRole("button", { name: /^Invite .* again$/ })).toHaveCount(1);
    await page.getByRole("button", { name: "Invite exa@example.test again" }).click();
    await expect(page.getByText("https://example.test/new")).toBeVisible();
    await page.getByRole("button", { name: "Remove Ana Assessor" }).click();
    await expect(people(page)).toHaveCount(2);
    expect(changes).toEqual([
      { ...POST, body: { email: "exa@example.test" } },
      { method: "DELETE", path: "/hiring-manager/campaigns/c1/assessors/a1", body: null },
    ]);
  });

  test("stay as they were when a change fails", async ({ context, page, baseURL }) => {
    await openCampaign(context, page, baseURL!, {
      assessors: [ANA],
      change: () => ({ status: 409, body: { error: "This campaign has ended" } }),
    });
    await add(page, "new@example.test");
    await expect(page.getByText("This campaign has ended")).toBeVisible();
    await expect(page.getByLabel("Email address")).toHaveValue("new@example.test");
    await expect(people(page)).toHaveCount(1);
  });

  test("can't change on a deleted campaign", async ({ context, page, baseURL }) => {
    await openCampaign(context, page, baseURL!, { assessors: [ANA, EXA], status: "Archived" });
    await expect(people(page)).toHaveCount(2);
    await expect(page.getByLabel("Email address")).toHaveCount(0);
    await expect(people(page).getByRole("button")).toHaveCount(0);
  });
});

test.describe("assessors on the client's Team page", () => {
  const person = (name: string, more = {}) => ({ id: `m-${name}`, name, email: `${name.toLowerCase()}@example.test`, invited: false, expired: false, ...more });

  async function openTeam(context: BrowserContext, page: Page, baseURL: string, assessors: ReturnType<typeof person>[]) {
    const current = { assessors };
    const changes = await signIn(context, baseURL, {
      role: "client",
      read: (path) => {
        if (path === "/client/access") return { membershipId: "m-Olive", isOwner: true, areas: ["team"] };
        if (path === "/client/dashboard") {
          return {
            summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: { limit: 1, used: 0, available: 1 }, candidatesPendingReview: null, activeContract: null },
            accessCodes: [], hiringManagers: [], assessors: current.assessors,
            portalUsers: [
              { ...person("Olive"), isOwner: true, areas: ["team"] },
              { ...person("Rita", { invited: true, expired: true }), isOwner: false, areas: ["billing"] },
            ],
          };
        }
      },
      change: ({ path }) => {
        current.assessors = current.assessors.filter(({ id }) => !path.endsWith(id));
        return undefined;
      },
    });
    await page.goto("/client-dashboard/team");
    await expect(page.getByRole("heading", { name: "Hiring managers" })).toBeVisible();
    return changes;
  }

  test("can be removed, and their invitations cancelled", async ({ context, page, baseURL }) => {
    const changes = await openTeam(context, page, baseURL!, [person("Ana"), person("Ina", { invited: true })]);
    const list = page.getByRole("list", { name: "Assessors" });
    await expect(list.getByRole("listitem")).toHaveText([/Ana\s*ana@/, /Ina\s*Invited/]);
    await expect(page.getByRole("list", { name: "Client portal users" })).not.toContainText("Ana");
    const dialog = page.getByRole("alertdialog");
    await list.getByRole("button", { name: "Remove Ana" }).click();
    await expect(dialog).toContainText("They'll come off every campaign they interview for.");
    await dialog.getByRole("button", { name: "Remove" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await list.getByRole("button", { name: "Cancel the invitation to Ina" }).click();
    await dialog.getByRole("button", { name: "Cancel invitation" }).click();
    await expect(page.getByRole("heading", { name: "Assessors" })).toHaveCount(0);
    expect(changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "DELETE /client/users/m-Ana",
      "DELETE /client/users/invitations/m-Ina",
    ]);
  });

  test("don't show when there are none, and an invitation that ran out says so", async ({ context, page, baseURL }) => {
    await openTeam(context, page, baseURL!, []);
    await expect(page.getByRole("heading", { name: "Assessors" })).toHaveCount(0);
    await expect(page.getByRole("list", { name: "Client portal users" })).toContainText("Invitation expired");
  });
});
