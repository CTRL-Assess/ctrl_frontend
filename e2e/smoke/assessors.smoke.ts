import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn, type Setup } from "./support";

/**
 * Assessors: their own portal, and where hiring managers and clients manage
 * them. These are the real pages, signed in with a made-up session. The API is
 * made up here, so nothing is saved, and what the backend refuses is tested in
 * the backend.
 */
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
    const column = page.locator(".brief-panel").first();
    await expect(column.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveText(["Interviews"]);
    await expect(column.getByRole("navigation", { name: "More" }).getByRole("link")).toHaveText(["Support"]);
    for (const path of ["/hiring-manager-dashboard", "/client-dashboard", "/admin", "/candidate-dashboard/"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/assessor-dashboard\/?$/);
    }
  });

  test("has its own support page", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, { role: "assessor", read: () => undefined });
    await page.goto("/assessor-dashboard/support");
    await expect(page.getByRole("heading", { level: 1, name: "Support" })).toBeVisible();
    await expect(page.getByText("No tickets yet")).toBeVisible();
    await page.getByRole("button", { name: "Message CTRL Support" }).click();
    const form = page.getByRole("dialog", { name: "Message CTRL Support" });
    await expect(form).toContainText("Ask about your interviews or your account.");
    await expect(form).not.toContainText(/urgent/i);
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
        if (path.endsWith("/interview-settings")) return { minutes: 45, gapMinutes: 15, freeTimes: 3, questionsChosen: false };
        if (path.endsWith("/interview-questions")) return { minutes: 45, bank: null, own: [], set: null, locked: false, copyFrom: [] };
        if (path.endsWith("/interview-times")) return { times: [], assessors: [] };
        if (path.endsWith("/overview")) return { campaigns: [campaign], campaignDetails: [campaign], sessions: [], interviewsOn: current.assessors !== null };
        if (path === "/user/roles") return { current: "h1", roles: [{ id: "h1", portalRole: "hiring_manager", organizationId: "o1", organizationName: "North" }, { id: "a9", portalRole: "assessor", organizationId: "o1", organizationName: "North" }] };
        if (path.endsWith("/campaigns/c1")) return campaign;
      },
      change,
    });
    await page.goto("/hiring-manager-dashboard/campaigns/c1?tab=setup");
    await expect(page.getByRole("list", { name: "Hiring managers on this campaign" })).toBeVisible();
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
    await expect(page.getByText("We don't email them about it, so let them know.")).toBeVisible();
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
    // Someone who hasn't joined can't be on an interview, so it doesn't say they are.
    const dialog = page.getByRole("alertdialog");
    await page.getByRole("button", { name: "Remove ina@example.test" }).click();
    await expect(dialog).toContainText("They haven't joined yet");
    await dialog.getByRole("button", { name: "Keep them" }).click();
    await page.getByRole("button", { name: "Remove Ana Assessor" }).click();
    await expect(dialog).toContainText("Remove Ana Assessor from this campaign?");
    await expect(dialog).toContainText("They'll come off any of its interviews that haven't started, and we'll email them about each one.");
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(people(page)).toHaveCount(2);
    expect(changes).toEqual([
      { ...POST, body: { email: "exa@example.test" } },
      { method: "DELETE", path: "/hiring-manager/campaigns/c1/assessors/a1", body: null },
    ]);
  });

  test("can include the hiring manager, in one click", async ({ context, page, baseURL }) => {
    await context.addInitScript(() => localStorage.setItem("ctrl-portal-column", "full"));
    const ME: Assessor = { id: "a9", name: "Mia Me", email: "me@example.test", status: "active" };
    const { current, changes } = await openCampaign(context, page, baseURL!, {
      change: () => {
        current.assessors = [ME];
        return { body: { data: { outcome: "added", changed: true, inviteAcceptUrl: null } } };
      },
    });
    const menu = page.locator(".brief-panel").first();
    await expect(menu.getByRole("button", { name: "Interviews" })).toHaveCount(0);
    await page.getByRole("button", { name: "Add yourself" }).click();
    await expect(page.getByText("You're an assessor on this campaign now.")).toBeVisible();
    await expect(people(page)).toHaveText([/Mia Me/]);
    await expect(page.getByRole("button", { name: "Add yourself" })).toHaveCount(0);
    expect(changes).toEqual([{ ...POST, body: { self: true } }]);
    // Straight away, without signing in again.
    await expect(menu.getByRole("button", { name: "Interviews" })).toBeVisible();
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
            summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: { limit: 1, used: 0, available: 1 }, candidatesToPickUp: null, activeContract: null },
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
    await expect(page.getByRole("table", { name: "Team" })).toBeVisible();
    return changes;
  }

  test("can be removed, and their invitations cancelled", async ({ context, page, baseURL }) => {
    const changes = await openTeam(context, page, baseURL!, [person("Ana"), person("Ina", { invited: true })]);
    const tab = page.getByRole("button", { name: /^Assessors/ });
    const table = page.getByRole("table", { name: "Team" });
    await page.getByRole("button", { name: /^Account team/ }).click();
    await expect(table).toContainText("Olive");
    await expect(table).not.toContainText("Ana");
    await tab.click();
    await expect(table.getByRole("rowheader")).toHaveText([/Ana\s*ana@/, /Ina\s*Invited/]);
    const dialog = page.getByRole("alertdialog");
    await table.getByRole("link", { name: "Ana" }).click();
    await page.getByRole("button", { name: "Remove as assessor" }).click();
    await expect(dialog).toContainText("They'll come off every campaign they interview for.");
    await dialog.getByRole("button", { name: "Remove" }).click();
    await expect(table.getByRole("rowheader")).toHaveCount(1);
    await table.getByRole("link", { name: "Ina" }).click();
    await page.getByRole("button", { name: "Cancel invitation" }).click();
    await dialog.getByRole("button", { name: "Cancel invitation" }).click();
    await expect(tab).toHaveCount(0);
    expect(changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "DELETE /client/users/m-Ana",
      "DELETE /client/users/invitations/m-Ina",
    ]);
  });

  test("don't show when there are none, and an invitation that ran out says so", async ({ context, page, baseURL }) => {
    await openTeam(context, page, baseURL!, []);
    await expect(page.getByRole("button", { name: /^Assessors/ })).toHaveCount(0);
    await expect(page.getByRole("table", { name: "Team" })).toContainText("Invitation expired");
  });
});
