import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * Who runs a campaign: its owner, the helpers they choose, and whoever takes
 * over when someone leaves. The screens are the real ones; the API is made up
 * here, so nothing is saved. The pages only exist in development, so these are
 * skipped anywhere else.
 */
const person = (name: string, membershipId = name.toLowerCase()) => ({
  membershipId,
  name,
  email: `${membershipId}@example.test`,
});
const HARRY = person("Harry");
const HANA = person("Hana");
const COLIN = person("Colin");

type Call = { method: string; path: string; body: any };
type Answer = (call: Call) => { status?: number; body?: unknown } | undefined;

/** Answers every request, remembering the ones that change something. */
async function answerApi(
  context: BrowserContext,
  read: (path: string) => unknown,
  change: Answer = () => undefined,
) {
  const calls: Call[] = [];
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api", "").replace(/\/$/, "");
    if (request.method() === "GET") return route.fulfill({ json: read(path) ?? { data: null } });
    const call = { method: request.method(), path, body: request.postData() ? request.postDataJSON() : null };
    calls.push(call);
    const { status = 200, body = { data: {} } } = change(call) ?? {};
    return route.fulfill({ status, json: body });
  });
  return calls;
}

async function open(page: Page, path: string) {
  const response = await page.goto(path);
  test.skip(response?.status() === 404, "Only in development");
  await page.getByRole("button", { name: "Dismiss storage notice" }).click();
}

const campaign = (access: "owner" | "helper", status = "Live") => ({
  id: "c1", documentId: "c1", name: "Night call handlers", role: "Call handler", status,
  deliveryMode: "In-person", candidateCount: 0, sessions: 0, assessmentStack: [], nextMilestone: "Create a session",
  startDate: "05 Jan 2027, 09:00", endDate: "No end date", location: "Leeds", linkedAssessmentSlugs: [],
  assessmentSessions: [], joinedCandidates: [], access,
});

/** The campaign screens, with a team that changes as helpers do. */
async function openCampaign(
  context: BrowserContext,
  page: Page,
  access: "owner" | "helper",
  { helpers = [] as (typeof HANA)[], available = [HANA, COLIN], status = "Live", change = (() => undefined) as Answer } = {},
) {
  const everyone = [...new Set([...helpers, ...available])];
  let helping = helpers.map(({ membershipId }) => membershipId);
  const current = campaign(access, status);
  const calls = await answerApi(
    context,
    (path) => {
      if (path.endsWith("/team")) {
        return {
          data: {
            access,
            owner: HARRY,
            helpers: everyone.filter(({ membershipId }) => helping.includes(membershipId)),
            available: access === "owner" ? everyone.filter(({ membershipId }) => !helping.includes(membershipId)) : [],
          },
        };
      }
      if (path.endsWith("/overview")) return { data: { campaigns: [current], campaignDetails: [current], sessions: [] } };
      if (path.endsWith("/campaigns/c1")) return { data: current };
    },
    (call) => {
      const answer = change(call);
      if (answer) return answer;
      const id = call.path.split("/").pop()!;
      helping = call.method === "PUT" ? [...helping, id] : helping.filter((item) => item !== id);
    },
  );
  await open(page, "/demo/hiring-manager-campaigns?campaign=c1");
  return calls;
}
const people = (page: Page) => page.getByRole("list", { name: "People on this campaign" }).getByRole("listitem");
const choose = async (page: Page, label: string | RegExp, option: RegExp | string) => {
  await page.getByLabel(label).click();
  await page.getByRole("option", { name: option }).click();
};

test("the owner adds a helper and takes them off again", async ({ context, page }) => {
  const calls = await openCampaign(context, page, "owner");
  await expect(people(page)).toHaveText([/Harry\s*Owner/]);
  await expect(page.getByRole("button", { name: "Add helper" })).toBeDisabled();

  await choose(page, "Hiring manager to add", /Hana/);
  await page.getByRole("button", { name: "Add helper" }).click();
  await expect(people(page)).toHaveText([/Harry\s*Owner/, /Hana\s*Helper/]);

  // Someone who already helps can't be chosen again.
  await page.getByLabel("Hiring manager to add").click();
  await expect(page.getByRole("option")).toHaveText([/Colin/]);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Remove Hana" }).click();
  await expect(people(page)).toHaveText([/Harry\s*Owner/]);
  expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
    "PUT /hiring-manager/campaigns/c1/helpers/hana",
    "DELETE /hiring-manager/campaigns/c1/helpers/hana",
  ]);
});

test("a helper can work on it but not delete it or choose helpers", async ({ context, page }) => {
  await openCampaign(context, page, "helper", { helpers: [HANA] });
  await expect(people(page)).toHaveText([/Harry\s*Owner/, /Hana\s*Helper/]);
  await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create session" })).toBeVisible();
  for (const name of ["Delete", "Add helper", "Remove Hana"]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
  await page.goto("/demo/hiring-manager-campaigns");
  await expect(page.getByText("Helping")).toBeVisible();
});

test("the owner's own campaigns aren't marked as helping, and can be deleted", async ({ context, page }) => {
  await openCampaign(context, page, "owner", { available: [] });
  await expect(page.getByText("Your organisation has no other hiring managers to ask.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete" })).toBeVisible();
  await page.goto("/demo/hiring-manager-campaigns");
  await expect(page.getByRole("heading", { name: "Night call handlers" })).toBeVisible();
  await expect(page.getByText("Helping")).toHaveCount(0);
});

test("a change that fails says why and leaves the list alone", async ({ context, page }) => {
  await openCampaign(context, page, "owner", {
    change: () => ({ status: 404, body: { error: "That hiring manager has left." } }),
  });
  await choose(page, "Hiring manager to add", /Hana/);
  await page.getByRole("button", { name: "Add helper" }).click();
  await expect(page.getByText("That hiring manager has left.")).toBeVisible();
  await expect(people(page)).toHaveText([/Harry\s*Owner/]);
});

test("a deleted campaign's helpers can't change", async ({ context, page }) => {
  await openCampaign(context, page, "owner", { helpers: [HANA], status: "Archived" });
  await expect(people(page)).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Remove Hana" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add helper" })).toHaveCount(0);
});

const seat = (name: string, seatNumber: number, campaigns: string[], status = "active") => ({
  documentId: `m-${name}`, name, email: `${name.toLowerCase()}@example.test`, status,
  seatId: `seat-${seatNumber}`, seatNumber, seatLabel: `Seat ${seatNumber}`, candidatesOnboarded: 0,
  campaigns: campaigns.map((title) => ({
    documentId: title, name: title, jobRole: "Call handler", campaignStatus: "Live", candidatesOnboarded: 0,
  })),
});

async function openTeam(
  context: BrowserContext,
  page: Page,
  hiringManagers: ReturnType<typeof seat>[],
  change?: Answer,
) {
  const calls = await answerApi(
    context,
    (path) => {
      if (path === "/auth/session") {
        return {
          user: { id: "u1", email: "olive@example.test", firstName: "Olive", lastName: "Owner", role: "client", totpEnabled: true },
          expires: "2030-01-01T00:00:00Z",
        };
      }
      if (path === "/user/profile") return { id: "u1", hasCompletedEqualityMonitoring: true };
      if (path === "/client/dashboard") {
        return {
          data: {
            summary: {
              client: { documentId: "o1", name: "Northshire Control", features: null },
              seats: { limit: 2, used: hiringManagers.length, available: 0 },
              availableAccessCodes: 0, candidatesPendingReview: 0, activeContract: null,
            },
            campaigns: [], accessCodes: [], hiringManagers,
          },
        };
      }
    },
    change,
  );
  await open(page, "/demo/account-roles");
  // Signing in reports itself; only the changes to the team matter here.
  return () => calls.filter(({ path }) => path.startsWith("/client/")).map(({ path, body }) => [path, body]);
}
const release = (page: Page) => page.getByRole("button", { name: "Release seat" }).first().click();

test("removing someone asks who takes over their campaigns, and moves them first", async ({ context, page }) => {
  const calls = await openTeam(context, page, [seat("Harry", 1, ["Nights", "Days"]), seat("Hana", 2, [])]);
  await release(page);
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("heading")).toHaveText("Remove Harry from Seat 1?");
  const remove = dialog.getByRole("button", { name: "Remove from seat" });
  await expect(remove).toBeDisabled();
  await choose(page, "Who takes over their 2 campaigns?", /Hana/);
  await remove.click();
  await expect(dialog).toBeHidden();
  expect(calls()).toEqual([
    ["/client/seats/seat-1/move-campaigns", { toSeatId: "seat-2" }],
    ["/client/hiring-managers/m-Harry/release", {}],
  ]);
});

test("nobody is removed if their campaigns can't be moved", async ({ context, page }) => {
  const calls = await openTeam(
    context, page,
    [seat("Harry", 1, ["Nights"]), seat("Hana", 2, [])],
    ({ path }) => path.endsWith("move-campaigns") ? { status: 409, body: { error: "Nobody has that seat." } } : undefined,
  );
  await release(page);
  await choose(page, "Who takes over their campaign?", /Hana/);
  await page.getByRole("button", { name: "Remove from seat" }).click();
  await expect(page.getByRole("alertdialog").getByRole("alert")).toHaveText("Nobody has that seat.");
  expect(calls().map(([path]) => path)).toEqual(["/client/seats/seat-1/move-campaigns"]);
});

test("the decision can wait, and nothing is asked when there's nothing to move", async ({ context, page }) => {
  const calls = await openTeam(context, page, [seat("Harry", 1, ["Nights"]), seat("Hana", 2, [])]);
  await release(page);
  await choose(page, "Who takes over their campaign?", "Decide later");
  await page.getByRole("button", { name: "Remove from seat" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  expect(calls().map(([path]) => path)).toEqual(["/client/hiring-managers/m-Harry/release"]);

  await page.getByRole("button", { name: "Release seat" }).nth(1).click();
  await expect(page.getByRole("alertdialog").getByRole("combobox")).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(calls()).toHaveLength(1);
});

test("campaigns someone left behind can be moved later", async ({ context, page }) => {
  const calls = await openTeam(context, page, [seat("Harry", 1, ["Nights"], "previous"), seat("Hana", 2, [])]);
  await expect(page.getByText("Needs someone to take over")).toBeVisible();
  await page.getByRole("button", { name: /Harry/ }).click();
  await choose(page, /Nobody can open this campaign/, /Hana/);
  await page.getByRole("button", { name: "Move campaigns" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(calls()).toEqual([["/client/seats/seat-1/move-campaigns", { toSeatId: "seat-2" }]]);
});

test("with nobody to take over, it says what to do instead", async ({ context, page }) => {
  await openTeam(context, page, [seat("Harry", 1, ["Nights"])]);
  await release(page);
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Nobody can open their campaign until you invite someone to Seat 1");
  await expect(dialog.getByRole("combobox")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Remove from seat" })).toBeEnabled();
});
