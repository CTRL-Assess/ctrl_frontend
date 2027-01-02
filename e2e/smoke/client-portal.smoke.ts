import { expect, test, type Page } from "@playwright/test";
import { type Answer, type Call, signIn } from "./support";

/**
 * The client portal's own pages: Overview, Team's panels, Billing, Activity and
 * Support, and what every form does with a wrong answer. The API is made up
 * here, so nothing is saved, sent or paid.
 */
const ALL = ["final_candidates", "reports", "team", "billing", "agreement", "activity_log"];
const DASH = "/client-dashboard";
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const manager = (id: string, name: string, more = {}) => ({ documentId: id, name, email: `${id}@example.test`, status: "active", seatId: `s-${id}`, seatNumber: 1, seatLabel: "Seat 1", openCampaigns: 0, ...more });
const user = (id: string, name: string, areas: string[], more = {}) => ({ id, name, email: `${id}@example.test`, areas, isOwner: false, invited: false, expired: false, ...more });
const passed = (id: string, candidateName: string) => ({
  documentId: id, candidateName, candidateEmail: `${id}@example.test`, campaignName: "Nights", role: "Call handler",
  steps: [{ step: "passed_on", reason: null, by: "Hana Manager", at: daysAgo(2) }],
});
const invoice = (id: string, subject: string, more = {}) => ({
  id, requestNumber: id.toUpperCase(), subject, status: "invoice_sent", billingStatus: "invoice_sent", amountDuePence: 45_000, currency: "gbp", createdAt: daysAgo(1), requestKind: "client_upgrade", upgradeType: "seat_increase", payload: {}, ...more,
});

type World = {
  areas?: string[];
  isOwner?: boolean;
  seats?: { limit: number; used: number; available: number };
  managers?: object[];
  users?: object[];
  assessors?: object[];
  /** Interviews are switched on. Off, as it is for most clients. */
  interviews?: boolean;
  candidates?: object[];
  requests?: object[];
  entitlements?: object;
  read?: Record<string, unknown>;
  change?: (call: Call) => Answer | undefined;
};
async function open(page: Page, baseURL: string, path: string, world: World = {}) {
  const changes = await signIn(page.context(), baseURL, {
    role: "client",
    change: world.change,
    // Asked each time, so a test can change what's there.
    read: (asked) => { const { areas = ALL } = world; return ({
      "/client/access": { membershipId: "me", isOwner: world.isOwner ?? false, areas },
      "/client/dashboard": {
        summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: areas.includes("team") ? world.seats ?? { limit: 3, used: 2, available: 1 } : null, candidatesToPickUp: null, activeContract: null },
        accessCodes: [], hiringManagers: world.managers ?? [manager("hana", "Hana Manager")], portalUsers: world.users ?? [user("me", "Mia Me", areas)], assessors: world.assessors ?? [], canHaveAssessors: world.interviews ?? false,
      },
      "/client/shared-candidates": world.candidates ?? [],
      ...Object.fromEntries((world.candidates ?? []).map(({ documentId }: any) => [`/client/shared-candidates/${documentId}/report`, { results: [] }])),
      "/client/entitlements": {
        contractActive: true, contract: { seatCount: 3, startDate: "2026-02-01", endDate: "2027-12-31", daysUntilExpiry: 365, tier: "professional" }, client: { autoRenew: true }, platformFeatures: {}, deliveryFeatures: { deliveryRemote: true },
        defaultAssessments: [{ slug: "typing", title: "Typing Assessment" }], additionalAssessments: [], requestableAssessments: [{ slug: "call-simulation", title: "Call Simulation Assessment", summary: "Calls." }], canRequestUpgrades: true, agreementNeeded: null, ...world.entitlements,
      },
      "/client/upgrade-requests": world.requests ?? [],
      "/client/billing/pricing": { currency: "gbp", seatMonthlyPence: 4_500, assessmentAddonPence: 120_000, featurePrices: {} },
      ...world.read,
    } as Record<string, unknown>)[asked]; },
  });
  await page.goto(path);
  await expect(page.locator("h1").first()).toBeVisible();
  return changes;
}
const section = (page: Page, name: string) => page.getByRole("main").getByRole("region", { name, exact: true });
const leaving = (page: Page) => page.getByRole("alertdialog", { name: /^Leave without/ });

test("a new client is shown what to set up, and only what they can do", async ({ page, baseURL }) => {
  const fresh = { managers: [], entitlements: { contractActive: false, contract: null, agreementNeeded: "first" }, seats: { limit: 3, used: 0, available: 3 } };
  await open(page, baseURL!, DASH, { ...fresh, isOwner: true, users: [user("me", "Mia Me", ["team", "billing", "agreement"], { isOwner: true })] });
  await expect(section(page, "Getting started").getByRole("listitem")).toHaveText([/Accept your agreement/, /Pay for your first year/, /Invite a hiring manager/, /Choose who picks up candidates/]);
  await page.context().unrouteAll();
  await open(page, baseURL!, DASH, { ...fresh, areas: ["billing"] });
  await expect(section(page, "Getting started").getByRole("listitem")).toHaveText([/Pay for your first year/]);
});

test("people who manage the team are warned when nobody can see final candidates", async ({ page, baseURL }) => {
  await open(page, baseURL!, DASH, { areas: ["team"] });
  await expect(page.getByText("Nobody can see final candidates")).toBeVisible();
  await page.getByRole("link", { name: "Give someone access" }).click();
  await expect(page.getByRole("dialog", { name: "Invite someone" }).getByRole("checkbox", { name: "Final candidates" })).toBeChecked();
});

test("a contract that's ending soon is only shown to people with Billing", async ({ page, baseURL }) => {
  const soon = { entitlements: { contract: { seatCount: 3, startDate: "2026-02-01", endDate: "2027-02-01", daysUntilExpiry: 40, tier: "professional" }, client: { autoRenew: false } } };
  await open(page, baseURL!, DASH, { ...soon, areas: ["billing"] });
  await expect(section(page, "Waiting for you")).toContainText("Your contract ends on 01 Feb 2027");
  await expect(section(page, "Waiting for you")).toContainText("Auto-renew is off");
  await page.context().unrouteAll();
  await open(page, baseURL!, DASH, { ...soon, areas: ["agreement"] });
  await expect(page.getByText("Nothing's waiting for you.")).toBeVisible();
  await expect(page.getByText(/contract ends/)).toHaveCount(0);
});

const OWNER = ["team", "billing", "agreement", "activity_log"];
const owner = (areas: string[]) => user("me", "Mia Me", areas, { isOwner: true, isMainOwner: true });
const RITA = user("rita", "Rita Recruiter", ["final_candidates"]);
const show = (page: Page) => page.getByRole("switch", { name: "Show candidates" });
const menuLink = (page: Page) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Candidates/ });

test("an owner can hide candidates, and bring them back", async ({ page, baseURL }) => {
  const world: World = { isOwner: true, users: [owner(ALL), RITA], candidates: [passed("p1", "Paula Pass")] };
  world.change = ({ body }) => { world.areas = [...OWNER, ...body.areas.filter((area: string) => !OWNER.includes(area))]; world.users = [owner(world.areas), RITA]; return undefined; };
  const changes = await open(page, baseURL!, DASH, world);
  await expect(menuLink(page)).toBeVisible();
  await show(page).click();
  const ask = page.getByRole("alertdialog", { name: "Hide candidates?" });
  await expect(ask).toContainText("You won't see candidates or get emails about them.");
  await expect(ask.getByRole("link", { name: "Invite recruitment" })).toHaveCount(0);
  await ask.getByRole("button", { name: "Cancel" }).click();
  expect(changes).toEqual([]);
  await show(page).click();
  await ask.getByRole("button", { name: "Hide candidates" }).click();
  await expect(menuLink(page)).toHaveCount(0);
  await expect(page.getByText("Paula Pass")).toHaveCount(0);
  await expect(page.getByText("Candidates are hidden, and you don't get emails about them.")).toBeVisible();
  await page.goto(`${DASH}/candidates`);
  await page.getByRole("link", { name: "Open Overview" }).click();
  await show(page).click();
  await expect(menuLink(page)).toBeVisible();
  await expect(section(page, "Waiting for you")).toContainText("Paula Pass");
  expect(changes.map(({ body }) => body.areas.includes("final_candidates"))).toEqual([false, true]);
});

test("hiding candidates from the only person who sees them asks for recruitment first", async ({ page, baseURL }) => {
  await open(page, baseURL!, DASH, { isOwner: true, users: [owner(ALL)] });
  await show(page).click();
  const ask = page.getByRole("alertdialog", { name: "Hide candidates?" });
  await expect(ask).toContainText("Nobody else can see candidates.");
  await expect(ask.getByRole("button", { name: "Hide anyway" })).toBeVisible();
  await ask.getByRole("link", { name: "Invite recruitment" }).click();
  const invite = page.getByRole("dialog", { name: "Invite someone" });
  await expect(invite.getByRole("button", { name: "Recruitment" })).toHaveAttribute("aria-pressed", "true");
  await expect(invite.getByRole("checkbox", { name: "Final candidates" })).toBeChecked();
});

test("an owner who's also a hiring manager is asked before seeing candidates", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, DASH, { areas: OWNER, isOwner: true, users: [owner(OWNER), RITA], change: ({ body }) => (body.allowBothRoles ? undefined : { status: 409, body: { error: "…", code: "both_roles", canAllow: true } }) });
  await show(page).click();
  await page.getByRole("alertdialog", { name: "You're also a hiring manager here" }).getByRole("button", { name: "Allow both" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(changes.map(({ body }) => body.allowBothRoles)).toEqual([undefined, true]);
});

test("only owners get that switch", async ({ page, baseURL }) => {
  await open(page, baseURL!, DASH);
  await expect(section(page, "Hiring manager seats")).toBeVisible();
  await expect(show(page)).toHaveCount(0);
});

test("an invite with a wrong email is caught, and leaving it half done is checked", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, `${DASH}/team`, { change: () => ({ status: 201, body: { data: { inviteAcceptUrl: "https://example.test/join" } } }) });
  await page.getByRole("button", { name: "Invite someone" }).click();
  const email = page.getByLabel("Email address");
  const asManager = page.getByRole("checkbox", { name: "Assessment team" });
  await asManager.click();
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText("Enter their email address.")).toBeVisible();
  await expect(email).toBeFocused();
  await email.fill("sam@hotmail");
  await email.blur();
  await expect(page.getByText("Enter the full email address, such as name@company.com.")).toBeVisible();
  await page.getByRole("button", { name: "Send invite" }).click();
  expect(changes).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(leaving(page)).toContainText("sam@hotmail isn't a full email address, and nobody has been invited yet.");
  await leaving(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(email).toHaveValue("sam@hotmail");
  await email.fill("sam@example.test");
  await expect(page.getByText("Enter the full email address")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(leaving(page)).toContainText("sam@example.test hasn't been invited yet.");
  await leaving(page).getByRole("button", { name: "Leave" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The page has to work afterwards.
  await page.getByRole("button", { name: "Invite someone" }).click();
  await email.fill("sam@example.test");
  await asManager.click();
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText("https://example.test/join")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

const LEN = manager("len", "Len Left", { status: "previous", seatNumber: 2, seatLabel: "Seat 2", seatId: "s2", openCampaigns: 2 });
test("Back asks before closing a half-filled invite, and goes back if they leave", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${DASH}/team`);
  const invite = page.getByRole("dialog", { name: "Invite someone" });
  await page.getByRole("button", { name: "Invite someone" }).click();
  // Nothing to lose yet, so it just closes.
  await page.goBack();
  await expect(invite).toHaveCount(0);

  await page.getByRole("button", { name: "Invite someone" }).click();
  const email = page.getByLabel("Email address");
  await email.fill("sam@example.test");
  for (let time = 0; time < 2; time += 1) {
    await page.evaluate(() => window.history.back());
    await expect(leaving(page)).toContainText("sam@example.test hasn't been invited yet.");
    await leaving(page).getByRole("button", { name: "Keep editing" }).click();
    await expect(email).toHaveValue("sam@example.test");
    await expect(page).toHaveURL(/invite=someone/);
  }
  await page.evaluate(() => window.history.back());
  await leaving(page).getByRole("button", { name: "Leave" }).click();
  await expect(invite).toHaveCount(0);
  await expect(page).toHaveURL(/\/team(\?tab=everyone)?$/);
  // The page, and Back, have to work afterwards.
  await page.getByRole("button", { name: "Invite someone" }).click();
  await expect(email).toHaveValue("");
  await page.goBack();
  await expect(invite).toHaveCount(0);
});

test("Back from an invite another page opened asks, then goes to that page", async ({ page, baseURL }) => {
  await open(page, baseURL!, DASH, { areas: ["team"] });
  await page.evaluate(() => { (window as any).samePage = true; });
  await page.getByRole("link", { name: "Give someone access" }).click();
  await expect(page.getByRole("dialog", { name: "Invite someone" })).toBeVisible();
  await page.getByLabel("Email address").fill("sam@example.test");
  await page.evaluate(() => window.history.back());
  await expect(leaving(page)).toContainText("sam@example.test hasn't been invited yet.");
  await expect(page).toHaveURL(/\/team\?/);
  await leaving(page).getByRole("button", { name: "Leave" }).click();
  await expect(page).toHaveURL(new RegExp(`${DASH}$`));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // It got there without loading the site again.
  expect(await page.evaluate(() => (window as any).samePage)).toBe(true);
});

test("saving someone's access closes the panel without asking", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${DASH}/team`, { isOwner: true, users: [owner(ALL), user("rita", "Rita Recruiter", ["billing"])] });
  await page.getByRole("link", { name: /Rita Recruiter/ }).click();
  const panel = page.getByRole("dialog", { name: "Rita Recruiter" });
  await panel.getByRole("checkbox", { name: "Team", exact: true }).click();
  await page.evaluate(() => window.history.back());
  await leaving(page).getByRole("button", { name: "Keep editing" }).click();
  await panel.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText("Rita Recruiter's access is saved.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).not.toHaveURL(/person=/);
});

test("campaigns left behind can go to someone else before the invite is sent", async ({ page, baseURL }) => {
  let refuse = true;
  const changes = await open(page, baseURL!, `${DASH}/team?invite=seat-2`, {
    managers: [manager("hana", "Hana Manager"), LEN],
    change: ({ path }) => (path.endsWith("/move-campaigns") ? (refuse ? { status: 503, body: { error: "We couldn't move the campaigns" } } : undefined) : { status: 201, body: { data: { inviteAcceptUrl: "https://example.test/join" } } }),
  });
  const who = page.getByRole("radiogroup", { name: "Who takes over Len Left's 2 campaigns?" });
  await expect(who.getByRole("radio", { name: "The person you're inviting" })).toBeChecked();
  await page.getByLabel("Email address").fill("sam@example.test");
  await who.getByRole("radio", { name: /^Hana Manager/ }).click();
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText("We couldn't move the campaigns")).toBeVisible();
  expect(changes.map(({ path }) => path)).toEqual(["/client/seats/s2/move-campaigns"]);
  refuse = false;
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText("Hana Manager has taken over Len Left's 2 campaigns.")).toBeVisible();
  await expect(page.getByText("https://example.test/join")).toBeVisible();
  expect(changes.slice(1).map(({ path }) => path)).toEqual(["/client/seats/s2/move-campaigns", "/client/hiring-managers/invite"]);
});

test("whoever is invited takes the campaigns over unless that's changed", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, `${DASH}/team?invite=seat-2`, { managers: [manager("hana", "Hana Manager"), LEN] });
  await page.getByLabel("Email address").fill("sam@example.test");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect.poll(() => changes.map(({ path }) => path)).toEqual(["/client/hiring-managers/invite"]);
});

const JOIN = { status: 201, body: { data: { inviteAcceptUrl: "https://example.test/join" } } };
const tick = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true }).click();

test("one person is listed once, with everything they do", async ({ page, baseURL }) => {
  const sam = { email: "Sam@example.test" };
  await open(page, baseURL!, `${DASH}/team`, { managers: [manager("sam", "Sam Several", { openCampaigns: 2 })], users: [user("me", "Mia Me", ALL), user("sam-c", "Sam Several", ["billing"], sam)] });
  const table = page.getByRole("table", { name: "Team" });
  await expect(table.getByRole("rowheader")).toHaveCount(2);
  await expect(table.getByRole("row", { name: "Sam Several" })).toContainText(/Assessment team.*Seat 1.*2 open campaigns.*Account team.*Billing/);
  // Each role has its own id, and either opens them.
  for (const id of ["sam", "sam-c"]) {
    await page.goto(`${DASH}/team?person=${id}`);
    const panel = page.getByRole("dialog", { name: "Sam Several" });
    await expect(panel.getByRole("button", { name: "Release seat" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Remove from account team" })).toBeVisible();
    await expect(panel.getByRole("button", { name: /^Add / })).toHaveCount(0);
  }
});

test("the invite shows every seat, and which can be used", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, `${DASH}/team?invite=someone`, { managers: [manager("hana", "Hana Manager"), LEN], change: () => JOIN });
  await expect(page.getByText("2 of 3 seats free.")).toBeVisible();
  await tick(page, "Assessment team");
  const seats = page.getByRole("radiogroup", { name: "Which seat?" });
  await expect(seats.getByRole("radio", { name: /Seat 1.*Hana Manager/ })).toBeDisabled();
  await expect(seats.getByRole("radio", { name: /Seat 2.*was Len Left's/ })).toBeEnabled();
  // The one with nobody's campaigns in it comes first.
  await expect(seats.getByRole("radio", { name: /Seat 3.*Free/ })).toBeChecked();
  await expect(page.getByRole("radiogroup", { name: /Who takes over/ })).toHaveCount(0);
  await seats.getByRole("radio", { name: /Seat 2/ }).click();
  await expect(page.getByRole("radiogroup", { name: /Who takes over/ })).toBeVisible();
  await page.getByLabel("Email address").fill("sam@example.test");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText("https://example.test/join")).toBeVisible();
  expect(changes.map(({ body }) => body.seatNumber)).toEqual([2]);
});

test("someone can be given both roles, and only what failed is sent again", async ({ page, baseURL }) => {
  let refuse = true;
  const changes = await open(page, baseURL!, `${DASH}/team?invite=someone`, { change: ({ path }) => (path === "/client/users" && refuse ? { status: 503, body: { error: "We couldn't send the email." } } : JOIN) });
  const send = page.getByRole("button", { name: "Send invite" });
  await page.getByLabel("Email address").fill("sam@example.test");
  await send.click();
  await expect(page.getByText("Choose at least one.")).toBeVisible();
  await tick(page, "Assessment team");
  await tick(page, "Account team");
  await page.getByRole("button", { name: "Finance" }).click();
  await send.click();
  await expect(page.getByText("The assessment team invite was sent, but the rest wasn't. We couldn't send the email.")).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeDisabled();
  refuse = false;
  await send.click();
  await expect(page.getByRole("dialog", { name: "sam@example.test is invited" })).toContainText("need to accept each one");
  await expect(page.getByText("https://example.test/join")).toHaveCount(2);
  expect(changes.map(({ path }) => path)).toEqual(["/client/hiring-managers/invite", "/client/users", "/client/users"]);
});

test("a hiring manager who would see final candidates needs an owner, before anything is sent", async ({ page, baseURL }) => {
  const fill = async () => {
    await page.getByLabel("Email address").fill("sam@example.test");
    await tick(page, "Assessment team");
    await tick(page, "Account team");
    await page.getByRole("button", { name: "Recruitment" }).click();
    await page.getByRole("button", { name: "Send invite" }).click();
  };
  const refused = await open(page, baseURL!, `${DASH}/team?invite=someone`);
  await fill();
  await expect(page.getByText("Only an owner can allow that. Nothing was sent.")).toBeInViewport();
  await expect(page.getByRole("button", { name: "Allow both and send invite" })).toHaveCount(0);
  expect(refused).toEqual([]);
  await page.context().unrouteAll();
  const changes = await open(page, baseURL!, `${DASH}/team?invite=someone`, { isOwner: true, users: [owner(ALL)], change: () => JOIN });
  await fill();
  await page.getByRole("button", { name: "Allow both and send invite" }).click();
  await expect(page.getByRole("dialog", { name: "sam@example.test is invited" })).toBeVisible();
  expect(changes.map(({ body }) => body.allowBothRoles)).toEqual([true, true]);
});

test("trying a failed invite again doesn't ask an owner to allow both roles again", async ({ page, baseURL }) => {
  let refuse = true;
  const changes = await open(page, baseURL!, `${DASH}/team?invite=someone`, {
    isOwner: true, users: [owner(ALL)],
    change: ({ path }) => (path === "/client/users" && refuse ? { status: 503, body: { error: "We couldn't send the email." } } : JOIN),
  });
  const send = page.getByRole("button", { name: "Send invite", exact: true });
  const allow = page.getByRole("button", { name: "Allow both and send invite" });
  await page.getByLabel("Email address").fill("sam@example.test");
  await tick(page, "Assessment team");
  await tick(page, "Account team");
  await page.getByRole("button", { name: "Recruitment" }).click();
  await send.click();
  await allow.click();
  await expect(page.getByText("The assessment team invite was sent, but the rest wasn't.")).toBeVisible();
  // Their answer was about what they'd chosen, so changing that asks again.
  await tick(page, "Billing");
  await send.click();
  await allow.click();
  await expect(page.getByText("We couldn't send the email.")).toBeVisible();
  refuse = false;
  await send.click();
  await expect(page.getByRole("dialog", { name: "sam@example.test is invited" })).toBeVisible();
  expect(changes.map(({ path, body }) => [path, body.allowBothRoles])).toEqual([
    ["/client/hiring-managers/invite", true], ["/client/users", true], ["/client/users", true], ["/client/users", true],
  ]);
});

test("someone who's here already can be given another role", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, `${DASH}/team?person=hana`, { change: () => JOIN });
  // Assessor isn't there, as interviews are off.
  await expect(page.getByRole("button", { name: /^Add / })).toHaveCount(1);
  await page.getByRole("button", { name: "Add Account team" }).click();
  const panel = page.getByRole("dialog", { name: "Give Hana Manager another role" });
  await expect(panel.getByText("Already has Seat 1.")).toBeVisible();
  await expect(panel.getByLabel("Email address")).toHaveCount(0);
  await panel.getByRole("button", { name: "Finance" }).click();
  await panel.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByRole("dialog", { name: "Hana Manager is invited" })).toBeVisible();
  expect(changes.map(({ path, body }) => [path, body.email])).toEqual([["/client/users", "hana@example.test"]]);
});

/** What the page is told about their roles, and where switching leads. */
const ROLES = (...more: object[]) => ({ "/user/roles": { current: "me", roles: [{ id: "me", portalRole: "client", organizationId: "o1", organizationName: "Northshire Control" }, ...more] } });
const MANAGES = { id: "new-hm", portalRole: "hiring_manager", organizationId: "o1", organizationName: "Northshire Control" };

test("an owner can make themselves a hiring manager and an assessor, with no email", async ({ page, baseURL }) => {
  const switched: unknown[] = [];
  const world: World = {
    isOwner: true, interviews: true, areas: OWNER, users: [owner(OWNER)], read: ROLES(MANAGES),
    change: ({ path, body }) => {
      if (path === "/user/roles") switched.push(body);
      if (path === "/client/own-roles") return { status: 201, body: { data: { roleId: body.role === "assessor" ? "new-as" : "new-hm" } } };
    },
  };
  const changes = await open(page, baseURL!, `${DASH}/team?person=me`, world);
  await page.context().route((url) => url.pathname === "/dashboard", (route) => route.fulfill({ contentType: "text/html", body: "<h1>The new role's home</h1>" }));
  await page.getByRole("button", { name: "Add Assessment team" }).click();
  const panel = page.getByRole("dialog", { name: "Give yourself another role" });
  await expect(panel).toContainText("There's no email to accept.");
  await expect(panel.getByRole("checkbox", { name: "Account team" })).toHaveCount(0);
  await expect(panel.getByRole("checkbox", { name: "Assessment team" })).toBeChecked();
  await panel.getByRole("checkbox", { name: "Assessor" }).check();
  await panel.getByRole("button", { name: "Add", exact: true }).click();

  const done = page.getByRole("dialog", { name: "You have another role" });
  await expect(done.getByRole("region", { name: "Hiring manager" })).toContainText("Seat 2 is yours.");
  await expect(done.getByRole("region", { name: "Assessor" })).toBeVisible();
  expect(changes).toEqual([
    { method: "POST", path: "/client/own-roles", body: { role: "hiring_manager", seatNumber: 2, allowBothRoles: false } },
    { method: "POST", path: "/client/own-roles", body: { role: "assessor" } },
  ]);
  await done.getByRole("button", { name: "Open hiring manager" }).click();
  await expect(page.getByText("The new role's home")).toBeVisible();
  expect(switched).toEqual([{ roleId: "new-hm" }]);
});

test("the account menu offers a role they've just given themselves", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${DASH}/team?person=me&invite=hiring-manager`, { isOwner: true, areas: OWNER, users: [owner(OWNER)], read: ROLES(MANAGES) });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("dialog", { name: "You have another role" }).getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: /^Your account/ }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText([/Account Panel/, /Hiring manager/]);
});

test("an owner who sees final candidates is asked before managing too", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, `${DASH}/team?person=me&invite=hiring-manager`, { isOwner: true, users: [owner(ALL)] });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("You'd be a hiring manager and see final candidates.")).toBeVisible();
  expect(changes).toEqual([]);
  await page.getByRole("button", { name: "Allow both and add" }).click();
  await expect(page.getByRole("dialog", { name: "You have another role" })).toBeVisible();
  expect(changes.map(({ body }) => body)).toEqual([{ role: "hiring_manager", seatNumber: 2, allowBothRoles: true }]);
});

test("when one of their own roles fails, it says which they have and tries only the other", async ({ page, baseURL }) => {
  let down = true;
  const changes = await open(page, baseURL!, `${DASH}/team?person=me&invite=hiring-manager`, {
    isOwner: true, interviews: true, areas: OWNER, users: [owner(OWNER)],
    change: ({ body }) => (body.role === "assessor" && down ? { status: 503, body: { error: "Try again shortly." } } : { body: { data: { roleId: "x" } } }),
  });
  await page.getByRole("checkbox", { name: "Assessor" }).check();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("You're a hiring manager now, but the rest wasn't added. Try again shortly.")).toBeVisible();
  down = false;
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "You have another role" })).toBeVisible();
  expect(changes.map(({ body }) => body.role)).toEqual(["hiring_manager", "assessor", "assessor"]);
});

test("an owner can start from Invite someone, or take up an invitation of their own", async ({ page, baseURL }) => {
  const waiting = { documentId: "i9", expiresAt: "2030-01-01T00:00:00Z", status: "reserved", targetRole: "hiring_manager", invitedEmail: "me@example.test", seatNumber: 3, seatLabel: "Seat 3" };
  const overview = (accessCodes: object[]) => ({ "/client/dashboard": {
    summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: { limit: 3, used: 1, available: 2 }, candidatesToPickUp: null, activeContract: null },
    accessCodes, hiringManagers: [manager("hana", "Hana Manager")], portalUsers: [owner(OWNER)], assessors: [], canHaveAssessors: false,
  } });
  const changes = await open(page, baseURL!, `${DASH}/team`, { isOwner: true, areas: OWNER, read: overview([]) });
  await page.getByRole("button", { name: "Invite someone" }).click();
  await page.getByRole("button", { name: "Give yourself a role instead" }).click();
  await expect(page.getByLabel("Email address")).toHaveValue("me@example.test");
  await expect(page.getByLabel("Email address")).toBeFocused();
  await expect(page.getByRole("dialog", { name: "Give yourself another role" }).getByRole("button", { name: "Add", exact: true })).toBeVisible();

  await page.context().unrouteAll();
  const after = await open(page, baseURL!, `${DASH}/team?person=me`, { isOwner: true, areas: OWNER, read: overview([waiting]) });
  await expect(page.getByRole("button", { name: "Send it again" })).toHaveCount(0);
  await page.getByRole("button", { name: "Take it up now" }).click();
  await expect(page.getByText("You've been invited to Seat 3, so you'll have that one.")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "You have another role" })).toBeVisible();
  expect(changes).toEqual([]);
  expect(after.map(({ body }) => body)).toEqual([{ role: "hiring_manager", seatNumber: 3, allowBothRoles: false }]);
});

test("someone who manages the team but isn't an owner still sends invitations", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${DASH}/team?person=me&invite=hiring-manager`, { areas: ["team"] });
  await expect(page.getByRole("dialog", { name: "Give Mia Me another role" }).getByRole("button", { name: "Send invite" })).toBeVisible();
  await page.goto(`${DASH}/team?invite=someone`);
  await expect(page.getByRole("dialog", { name: "Invite someone" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Give yourself a role instead" })).toHaveCount(0);
});

test("assessors can be invited from Team, once interviews are on", async ({ page, baseURL }) => {
  const world: World = { change: () => JOIN };
  const changes = await open(page, baseURL!, `${DASH}/team`, world);
  await page.getByRole("button", { name: "Invite someone" }).click();
  await expect(page.getByRole("checkbox", { name: "Assessment team" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Assessor" })).toHaveCount(0);

  world.interviews = true;
  await page.goto(`${DASH}/team?tab=assessors`);
  await expect(page.getByText("No assessors yet")).toBeVisible();
  await page.getByRole("button", { name: "Invite someone" }).click();
  await expect(page.getByRole("checkbox", { name: "Assessor" })).toBeChecked();
  await page.getByLabel("Email address").fill("ana@example.test");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByRole("dialog", { name: "ana@example.test is invited" })).toContainText("https://example.test/join");
  await page.getByRole("button", { name: "Done" }).click();

  // Anyone here can be one too, whatever else they do.
  await page.goto(`${DASH}/team?person=hana`);
  await page.getByRole("button", { name: "Add Assessor" }).click();
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByRole("dialog", { name: "Hana Manager is invited" })).toBeVisible();
  expect(changes.map(({ path, body }) => [path, body])).toEqual([
    ["/client/assessors", { email: "ana@example.test" }],
    ["/client/assessors", { email: "hana@example.test" }],
  ]);
});

test("with every seat in use, the invite says how to get another", async ({ page, baseURL }) => {
  const full = { seats: { limit: 1, used: 1, available: 0 } };
  await open(page, baseURL!, `${DASH}/team`, full);
  await page.getByRole("button", { name: "Invite someone" }).click();
  await page.getByRole("checkbox", { name: "Assessment team" }).click();
  await expect(page.getByText("Your only seat is in use")).toBeVisible();
  await page.getByRole("dialog").getByRole("link", { name: "Add a seat in Billing" }).click();
  await expect(page).toHaveURL(/billing\/add/);
  await page.context().unrouteAll();
  await open(page, baseURL!, `${DASH}/team`, { ...full, areas: ["team"], users: [user("me", "Mia Me", ["team"]), user("finn", "Finn Finance", ["billing"])] });
  await page.getByRole("button", { name: "Invite someone" }).click();
  await page.getByRole("checkbox", { name: "Assessment team" }).click();
  await expect(page.getByText("Ask Finn Finance to add a seat.")).toBeVisible();
});

test("releasing a seat asks who takes over, and the page still works after", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, `${DASH}/team`, { managers: [manager("hana", "Hana Manager", { openCampaigns: 1 }), manager("jo", "Jo Other", { seatNumber: 2, seatLabel: "Seat 2" })] });
  await page.getByRole("link", { name: "Hana Manager" }).click();
  await page.getByRole("button", { name: "Release seat" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask.getByRole("button", { name: "Remove from seat" })).toBeDisabled();
  await ask.getByRole("radio", { name: /^Jo Other/ }).click();
  await ask.getByRole("button", { name: "Remove from seat" }).click();
  await expect(page.getByText("Hana Manager is removed, and Seat 1 is free.")).toBeVisible();
  expect(changes.map(({ path }) => path)).toEqual(["/client/seats/s-hana/move-campaigns", "/client/hiring-managers/hana/release"]);
  await page.getByRole("link", { name: "Jo Other" }).click();
  await expect(page.getByRole("dialog", { name: "Jo Other" })).toBeVisible();
});

test("a request adds up as things are added, is checked before leaving, and is sent once", async ({ page, baseURL }) => {
  const world: World = { requests: [], change: ({ path }) => {
    if (path !== "/client/upgrade-requests") return undefined;
    const request = invoice("upg-9", "Several changes", { upgradeType: "upgrade_bundle", monthlyAmountPence: 9_000, amountDuePence: 120_000 });
    world.requests = [request];
    return { status: 201, body: { data: request } };
  } };
  const changes = await open(page, baseURL!, `${DASH}/billing/add`, world);
  const box = page.getByRole("complementary", { name: "Your request" });
  await expect(box.getByRole("button", { name: "Send request" })).toBeDisabled();
  const seats = page.getByRole("spinbutton", { name: "Hiring manager seats" });
  await expect(page.getByRole("button", { name: "One seat fewer" })).toBeDisabled();
  // Half-typed, and too few, both go back to what they have.
  await seats.fill("");
  await expect(seats).toHaveValue("");
  await seats.fill("1");
  await seats.blur();
  await expect(seats).toHaveValue("3");
  await seats.fill("5");
  await page.getByRole("button", { name: "Add, Call Simulation Assessment" }).click();
  await expect(box).toContainText("£90.00 a month");
  await expect(box).toContainText("£1,200.00");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Team" }).click();
  await expect(leaving(page)).toBeVisible();
  await leaving(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/billing\/add/);
  await expect(seats).toHaveValue("5");
  // Search changes page without a link, so it has to ask as well.
  await page.getByRole("button", { name: /^Search/ }).click();
  await page.getByRole("combobox").fill("overview");
  await page.keyboard.press("Enter");
  await leaving(page).getByRole("button", { name: "Keep editing" }).click();
  await box.getByRole("button", { name: "Send request" }).click();
  await expect(page).toHaveURL(/tab=requests/);
  await expect(page.getByText("Your request is sent. It's ready to pay for below.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Requests" })).toContainText("Several changes");
  expect(changes.filter(({ path }) => path === "/client/upgrade-requests")).toHaveLength(1);
});

test("leaving a half-done request goes where they were going", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${DASH}/billing/add`);
  await page.getByRole("button", { name: "One more seat" }).click();
  await page.getByRole("link", { name: "Billing" }).first().click();
  await leaving(page).getByRole("button", { name: "Leave" }).click();
  await expect(page).toHaveURL(/\/client-dashboard\/billing\/?$/);
});

test("nobody can add to a plan that hasn't started", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${DASH}/billing/add`, { entitlements: { canRequestUpgrades: false } });
  await expect(page.getByText("You can add to your plan once your contract has started.")).toBeVisible();
  await expect(page.getByRole("button", { name: "One more seat" })).toBeDisabled();
  await page.goto(`${DASH}/billing`);
  await expect(page.getByRole("heading", { level: 1, name: "Billing" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Plan" }).or(page.getByRole("button", { name: "Plan" })).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Add to your plan" })).toHaveCount(0);
});

test("coming back from Stripe confirms the payment once and says so", async ({ page, baseURL }) => {
  const world: World = { requests: [invoice("u1", "One more seat")], change: ({ path }) => {
    if (path !== "/client/billing/confirm") return undefined;
    world.requests = [invoice("u1", "One more seat", { billingStatus: "paid", status: "paid" })];
    return { body: { data: { billingRequestDocumentId: "u1" } } };
  } };
  const changes = await open(page, baseURL!, `${DASH}/billing/?paid=1&session_id=cs_made_up`, world);
  await expect(page.getByText("Payment received. Your account is up to date.")).toBeVisible();
  await expect(page).toHaveURL(/\/billing\/?$/);
  await expect(page.getByRole("heading", { name: "Invoices ready to pay" })).toHaveCount(0);
  const confirms = changes.filter(({ path }) => path === "/client/billing/confirm");
  expect(new Set(confirms.map(({ body }) => body.stripeCheckoutSessionId))).toEqual(new Set(["cs_made_up"]));
});

test("a payment that can't be confirmed says what to do, and the invoice stays", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${DASH}/billing/?paid=1&session_id=cs_made_up`, { requests: [invoice("u1", "One more seat")], change: () => ({ status: 500, body: {} }) });
  await expect(page.getByText("We couldn't confirm your payment. If you were charged, refresh this page or contact CTRL Support.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Invoices ready to pay" })).toBeVisible();
});

test("every payment is checked before Stripe opens", async ({ page, baseURL }) => {
  const changes = await open(page, baseURL!, `${DASH}/billing`, { requests: [invoice("u1", "One more seat")], change: () => ({ status: 503, body: { error: "Stripe isn't answering. Try again in a minute." } }) });
  await page.getByRole("button", { name: /^Pay now/ }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("£450.00");
  expect(changes).toEqual([]);
  await ask.getByRole("button").last().click();
  await expect(page.getByText("Stripe isn't answering. Try again in a minute.")).toBeVisible();
  expect(changes.map(({ path, body }) => [path, body])).toEqual([["/client/billing/checkout", { billingRequestDocumentId: "u1" }]]);
});

const log = (id: string, who: string, actionType: string, resourceId: string, at: string) => ({ id, actorUserId: "x", actorDisplayName: who, actorRole: "client", actionType, resource: "candidate", resourceId, occurredAt: at, createdAt: at });
test("activity reads as sentences, and never names people they can't see", async ({ page, baseURL }) => {
  const person = passed("a1", "Paula Final");
  const read = { "/client/audit-logs": [
    log("l1", "Hana Manager", "candidate-decision.create", "a1", person.steps[0].at),
    log("l2", "Mia Me", "organization.seat_invitation.created", "i1", daysAgo(20)),
    log("l3", "Mia Me", "something.brand_new", "i1", daysAgo(21)),
  ] };
  await open(page, baseURL!, `${DASH}/activity`, { candidates: [person], read });
  await expect(page.getByText("Hana Manager passed on Paula Final")).toBeVisible();
  await expect(page.getByText("Mia Me: something brand new")).toBeVisible();
  await page.getByLabel("Find something").fill("paula");
  await expect(page.getByText("Showing 1 of 3")).toBeVisible();
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download as a spreadsheet" }).click();
  const file = await (await saving).createReadStream();
  let text = "";
  for await (const part of file) text += part;
  expect(text.split(/\r?\n/)[0].replace(/^\uFEFF/, "").replaceAll('"', "")).toBe("When,Who,Action,Record,Record name,Summary,Details");
  expect(text).toContain("Hana Manager passed on Paula Final");
  await page.context().unrouteAll();
  await open(page, baseURL!, `${DASH}/activity`, { areas: ["activity_log"], candidates: [person], read });
  await expect(page.getByText("Hana Manager recorded a decision about a candidate")).toBeVisible();
  await expect(page.getByText("Paula")).toHaveCount(0);
});

const ticket = (id: string, subject: string, status: string) => ({ id, ticketNumber: `CTRL-${id}`, subject, description: "It stopped working.", category: "bug", priority: "normal", status, createdAt: daysAgo(3), updatedAt: daysAgo(1) });
test("a ticket says what's missing, warns before leaving, then goes to CTRL", async ({ page, baseURL }) => {
  const sent: Call[] = [];
  await open(page, baseURL!, `${DASH}/support`, { change: (call) => {
    if (!call.path.startsWith("/support-tickets")) return undefined;
    sent.push(call);
    return { status: 201, body: { data: ticket("9", "The page is blank", "open") } };
  } });
  await page.getByRole("button", { name: "Create a ticket" }).click();
  const form = page.getByRole("dialog", { name: "Create a support ticket" });
  await form.getByRole("button", { name: "Send ticket" }).click();
  for (const missing of ["Choose what it's about.", "Add a subject.", "Tell us what happened."]) await expect(form.getByText(missing)).toBeVisible();
  await form.getByRole("button", { name: "Something isn't working" }).click();
  await form.getByLabel("Subject").fill("The page is blank");
  await form.getByLabel("What happened").fill("Too short");
  await form.getByRole("button", { name: "Send ticket" }).click();
  await expect(form.getByText("Add a bit more. It needs at least 20 characters.")).toBeVisible();
  await expect(form.getByLabel("What happened")).toBeFocused();
  expect(sent).toEqual([]);
  await form.getByRole("button", { name: "Cancel" }).click();
  await leaving(page).getByRole("button", { name: "Keep editing" }).click();
  await form.getByLabel("What happened").fill("I opened Team and nothing was there.");
  await form.getByRole("button", { name: "Send ticket" }).click();
  await expect(page.getByText("Your reference is CTRL-9.")).toBeVisible();
  expect(sent.map(({ body }) => [body.category, body.subject, body.priority])).toEqual([["bug", "The page is blank", undefined]]);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a reply half written is checked, and a fixed ticket can be closed", async ({ page, baseURL }) => {
  const sent: Call[] = [];
  await open(page, baseURL!, `${DASH}/support`, {
    read: { "/support-tickets/mine": [ticket("1", "A page is blank", "awaiting_user")], "/support-tickets/1/messages": [] },
    change: (call) => {
      if (!call.path.startsWith("/support-tickets")) return undefined;
      sent.push(call);
      return { body: { data: ticket("1", "A page is blank", "closed") } };
    },
  });
  await expect(page.getByText("1 ticket is waiting for your answer.")).toBeVisible();
  await page.getByRole("button", { name: /^A page is blank/ }).click();
  const panel = page.getByRole("dialog", { name: "A page is blank" });
  await panel.getByRole("textbox").fill("Still blank");
  await page.keyboard.press("Escape");
  await leaving(page).getByRole("button", { name: "Keep editing" }).click();
  await panel.getByRole("textbox").fill("");
  await panel.getByRole("button", { name: "Yes, it's fixed" }).click();
  await expect(panel.getByRole("textbox")).toHaveCount(0);
  expect(sent.map(({ body }) => body.action)).toEqual(["confirm"]);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("a message to a candidate that isn't finished is checked before closing", async ({ page, baseURL }) => {
  await open(page, baseURL!, `${DASH}/candidates?person=a1`, { candidates: [passed("a1", "Paula Final")], read: { "/client/shared-candidates/a1/message-templates": {} } });
  await page.getByRole("button", { name: "Send message" }).click();
  const form = page.getByRole("dialog", { name: "Message Paula Final" });
  await form.getByRole("button", { name: "Blank" }).click();
  await form.getByRole("button", { name: "Send email" }).click();
  await expect(form.getByText("Add a subject.")).toBeVisible();
  await expect(form.getByText("Write a message.")).toBeVisible();
  await form.getByLabel("Subject").fill("Your interview");
  await page.keyboard.press("Escape");
  await expect(leaving(page)).toContainText("Paula Final hasn't been sent anything");
  await leaving(page).getByRole("button", { name: "Leave" }).click();
  await expect(form).toHaveCount(0);
  // The panel underneath stays, and still works.
  await page.getByRole("dialog", { name: "Paula Final" }).getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
