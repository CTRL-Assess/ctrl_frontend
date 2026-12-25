import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";

/**
 * What each client user can open, and the Team page where that is chosen. These
 * are the real pages, signed in with a made-up session. The API is made up here,
 * so nothing is saved, and what the backend refuses is tested in the backend.
 */
const AREAS = ["final_candidates", "reports", "team", "billing", "agreement", "activity_log"];
/** Each page that needs an area: its menu item, and where its data comes from. */
const PAGES = [
  { area: "final_candidates", label: "Candidates", path: "/client-dashboard/candidates", heading: "Final candidates", data: "/client/shared-candidates" },
  { area: "team", label: "Team", path: "/client-dashboard/team", heading: "Team" },
  { area: "billing", label: "Billing", path: "/client-dashboard/billing", heading: "Billing", data: "/client/upgrade-requests" },
  { area: "agreement", label: "Agreement", path: "/client-dashboard/agreement", heading: "Agreement", data: "/client/agreement" },
  { area: "activity_log", label: "Activity", path: "/client-dashboard/activity", heading: /Activity/, data: "/client/audit-logs" },
];

const user = (name: string, areas: string[], more: { isOwner?: boolean; invited?: boolean } = {}) => ({
  id: `m-${name}`, name, email: `${name.toLowerCase()}@example.test`, isOwner: false, invited: false, expired: false, areas, ...more,
});
const OWNER_AREAS = AREAS.filter((area) => !["final_candidates", "reports"].includes(area));

type Call = { method: string; path: string; body: any };
type Setup = {
  areas: string[];
  /** Whose session it is: their id in `users`. */
  me?: string;
  isOwner?: boolean;
  users?: ReturnType<typeof user>[];
  contractActive?: boolean;
  change?: (call: Call) => { status?: number; body?: unknown } | undefined;
  accessFails?: () => boolean;
};

async function signIn(context: BrowserContext, baseURL: string, setup: Setup) {
  const secret = process.env.NEXTAUTH_SECRET;
  test.skip(!secret, "Needs the same NEXTAUTH_SECRET as the server");
  await context.addCookies([
    {
      name: "next-auth.session-token",
      value: await encode({ secret: secret!, token: { sub: "u1", role: "client", totpEnabled: true, lastActivity: Math.floor(Date.now() / 1000) } }),
      url: baseURL,
    },
  ]);
  const changes: Call[] = [];
  const read: string[] = [];
  const users = setup.users ?? [];
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api", "").replace(/\/$/, "");
    if (request.method() !== "GET") {
      const call = { method: request.method(), path, body: request.postData() ? request.postDataJSON() : null };
      const { status = 200, body = { data: {} } } = setup.change?.(call) ?? {};
      // Signing in reports itself; only changes to the client matter here.
      if (path.startsWith("/client/")) changes.push(call);
      return route.fulfill({ status, json: body });
    }
    read.push(path);
    const answers: Record<string, unknown> = {
      "/auth/session": { user: { id: "u1", email: "me@example.test", role: "client", totpEnabled: true }, expires: "2030-01-01T00:00:00Z" },
      "/user/profile": { id: "u1", hasCompletedEqualityMonitoring: true },
      "/client/access": { data: { membershipId: setup.me ?? "m-Me", isOwner: setup.isOwner ?? false, areas: setup.areas } },
      "/client/dashboard": {
        data: {
          summary: {
            client: { documentId: "o1", name: "Northshire Control" },
            seats: setup.areas.includes("team") ? { limit: 1, used: 0, available: 1 } : null,
            candidatesToPickUp: setup.areas.includes("final_candidates") ? 1 : null,
            activeContract: null,
          },
          accessCodes: [], hiringManagers: [], portalUsers: users,
        },
      },
      "/client/agreement": { data: { status: "not_ready", acceptances: [], wordings: [] } },
      "/client/entitlements": { data: { contractActive: setup.contractActive ?? true, contract: { seatCount: 3 }, client: {}, platformFeatures: {}, defaultAssessments: [], additionalAssessments: [], requestableAssessments: [], canRequestUpgrades: true } },
      "/client/shared-candidates": {
        data: [{ documentId: "a1", candidateName: "Fiona Final", candidateEmail: "fiona@example.test", campaignName: "Nights", role: "Call handler", steps: [{ step: "passed_on", reason: null, by: "Harry", at: "2026-12-20T10:00:00Z" }] }],
      },
    };
    if (path === "/client/access" && setup.accessFails?.()) {
      return route.fulfill({ status: 503, json: { error: "Your access could not be loaded" } });
    }
    return route.fulfill({ json: answers[path] ?? { data: [] } });
  });
  await context.addInitScript(() => localStorage.setItem("ctrl-storage-notice-dismissed-at", new Date().toISOString()));
  return { changes, read };
}
const noAccess = (page: Page) => page.getByText(/^You don't have access to/);
const menuLink = (page: Page, name: string) => page.locator('[data-sidebar="menu"]').getByRole("link", { name, exact: true });

for (const here of PAGES) {
  test(`${here.label} opens with its area on, and nothing else does`, async ({ context, page, baseURL }) => {
    const { read } = await signIn(context, baseURL!, { areas: [here.area] });
    await page.goto(here.path);
    await expect(page.getByRole("heading", { level: 1, name: here.heading })).toBeVisible();
    await expect(menuLink(page, "Support")).toBeVisible();
    for (const { label, path, data } of PAGES.filter((one) => one !== here)) {
      await expect(menuLink(page, label)).toHaveCount(0);
      await page.goto(path);
      await expect(noAccess(page)).toBeVisible();
      expect(read, "asked for data they can't have").not.toContain(data ?? "-");
    }
  });

  test(`${here.label} stays shut with everything else on`, async ({ context, page, baseURL }) => {
    const { read } = await signIn(context, baseURL!, { areas: AREAS.filter((area) => area !== here.area) });
    await page.goto(here.path);
    await expect(noAccess(page)).toBeVisible();
    await expect(menuLink(page, here.label)).toHaveCount(0);
    expect(read).not.toContain(here.data ?? "-");
  });
}

test("reports only show to people who were given them", async ({ context, page, baseURL }) => {
  const setup: Setup = { areas: ["final_candidates"] };
  await signIn(context, baseURL!, setup);
  await page.goto("/client-dashboard/candidates");
  await expect(page.getByText("Fiona Final")).toBeVisible();
  await expect(page.getByRole("button", { name: /Assessment results/ })).toHaveCount(0);
  setup.areas = ["final_candidates", "reports"];
  await page.reload();
  await expect(page.getByRole("button", { name: /Assessment results/ })).toBeVisible();
});

test("campaigns are gone from the client portal", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, { areas: AREAS });
  for (const path of ["/client-dashboard/campaigns", "/client-dashboard/campaigns/c1"]) {
    expect((await page.goto(path))?.status(), path).toBe(404);
  }
});

test("only people with billing are asked to pay", async ({ context, page, baseURL }) => {
  const setup: Setup = { areas: ["activity_log"], contractActive: false };
  const { read } = await signIn(context, baseURL!, setup);
  await page.goto("/client-dashboard");
  await expect(page.getByText("Someone with Billing access needs to do this.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Pay now" })).toHaveCount(0);
  expect(read).not.toContain("/client/upgrade-requests");
  setup.areas = ["billing"];
  await page.reload();
  await expect(page.getByRole("link", { name: "Pay now" })).toBeVisible();
});

test("access that can't be loaded can be tried again", async ({ context, page, baseURL }) => {
  let fails = true;
  await signIn(context, baseURL!, { areas: ["team"], accessFails: () => fails });
  await page.goto("/client-dashboard/team");
  await expect(page.getByText("Your access could not be loaded")).toBeVisible();
  fails = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Team" })).toBeVisible();
});

const OLIVE = user("Olive", OWNER_AREAS, { isOwner: true });
const asOlive = (more: Partial<Setup> = {}): Setup => ({
  areas: OWNER_AREAS, me: OLIVE.id, isOwner: true, users: [OLIVE, user("Finn", ["billing", "agreement"])], ...more,
});
const both = (canAllow: boolean) => ({ status: 409, body: { error: "…", code: "both_roles", canAllow } });

test("an owner starts from a preset and adjusts it", async ({ context, page, baseURL }) => {
  const { changes } = await signIn(context, baseURL!, asOlive({
    change: () => ({ status: 201, body: { data: { inviteAcceptUrl: "https://example.test/accept" } } }),
  }));
  await page.goto("/client-dashboard/team");
  await page.getByRole("button", { name: "Invite someone" }).click();
  await page.getByLabel("Email address").fill("rita@example.test");
  await expect(page.getByRole("button", { name: "Send invitation" })).toBeDisabled();
  await page.getByRole("button", { name: "Recruitment" }).click();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(1);
  // Reports need final candidates, so they come and go together.
  const candidates = page.getByRole("checkbox", { name: "Final candidates" });
  const reports = page.getByRole("checkbox", { name: "Assessment reports" });
  await reports.click();
  await candidates.click();
  await expect(reports).not.toBeChecked();
  await reports.click();
  await expect(candidates).toBeChecked();
  await expect(page.getByRole("button", { name: "Recruitment" })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText("https://example.test/accept")).toBeVisible();
  expect(changes).toEqual([
    { method: "POST", path: "/client/users", body: { email: "rita@example.test", owner: false, areas: ["final_candidates", "reports"], allowBothRoles: false } },
  ]);
});

test("an owner can invite another owner", async ({ context, page, baseURL }) => {
  const { changes } = await signIn(context, baseURL!, asOlive());
  await page.goto("/client-dashboard/team");
  await page.getByRole("button", { name: "Invite someone" }).click();
  await page.getByLabel("Email address").fill("owen@example.test");
  await page.getByRole("button", { name: "Owner", exact: true }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect.poll(() => changes.map(({ body }) => body)).toEqual([{ email: "owen@example.test", owner: true }]);
});

test("an owner switches on final candidates for themselves, and it shows straight away", async ({ context, page, baseURL }) => {
  const setup: Setup = asOlive({
    change: ({ body }) => {
      setup.areas = [...OWNER_AREAS, ...body.areas];
      return undefined;
    },
  });
  await signIn(context, baseURL!, setup);
  await page.goto("/client-dashboard/team");
  await expect(page.getByText("Everything except final candidates and assessment reports")).toBeVisible();
  await expect(menuLink(page, "Candidates")).toHaveCount(0);
  await page.getByRole("button", { name: "Change access for Olive" }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Final candidates" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(menuLink(page, "Candidates")).toBeVisible();
});

test("someone with team access can't change owners or themselves, or give what they don't have", async ({ context, page, baseURL }) => {
  const tess = user("Tess", ["team", "activity_log"]);
  await signIn(context, baseURL!, { areas: tess.areas, me: tess.id, users: [OLIVE, tess, user("Finn", ["billing"])] });
  await page.goto("/client-dashboard/team");
  const people = page.getByRole("list", { name: "Client portal users" });
  await expect(people.getByRole("listitem")).toHaveCount(3);
  await expect(people.getByRole("button")).toHaveCount(2);
  await page.getByRole("button", { name: "Change access for Finn" }).click();
  for (const preset of ["Recruitment", "Finance", "Full access"]) {
    await expect(page.getByRole("button", { name: preset })).toBeDisabled();
  }
  const can = { "Final candidates": false, "Assessment reports": false, Agreement: false, Team: true, "Activity log": true, Billing: true };
  for (const [name, enabled] of Object.entries(can)) {
    await expect(page.getByRole("checkbox", { name })).toBeEnabled({ enabled });
  }
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Invite someone" }).click();
  await expect(page.getByRole("button", { name: "Owner", exact: true })).toHaveCount(0);
});

test("the owner is asked before a hiring manager can see final candidates", async ({ context, page, baseURL }) => {
  const { changes } = await signIn(context, baseURL!, asOlive({
    change: ({ body }) => (body.allowBothRoles ? undefined : both(true)),
  }));
  await page.goto("/client-dashboard/team");
  await page.getByRole("button", { name: "Change access for Finn" }).click();
  await page.getByRole("checkbox", { name: "Final candidates" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Finn is also a hiring manager here.")).toBeVisible();
  await page.getByRole("button", { name: "Allow both and save" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(changes.map(({ body }) => body.allowBothRoles)).toEqual([undefined, true]);
});

test("anyone else is told only an owner can allow that", async ({ context, page, baseURL }) => {
  const ada = user("Ada", AREAS);
  await signIn(context, baseURL!, { areas: AREAS, me: ada.id, users: [ada, user("Finn", ["billing"])], change: () => both(false) });
  await page.goto("/client-dashboard/team");
  await page.getByRole("button", { name: "Change access for Finn" }).click();
  await page.getByRole("checkbox", { name: "Final candidates" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Only an owner can let them see final candidates too. Nothing was changed.");
  await expect(page.getByRole("button", { name: "Allow both and save" })).toHaveCount(0);
});

test("people can be removed and invitations cancelled, and a refusal is shown", async ({ context, page, baseURL }) => {
  let refuse = true;
  const { changes } = await signIn(context, baseURL!, asOlive({
    users: [OLIVE, user("Finn", ["billing"]), user("Rita", ["final_candidates"], { invited: true })],
    change: () => (refuse ? { status: 409, body: { error: "This is the client's only owner." } } : undefined),
  }));
  await page.goto("/client-dashboard/team");
  await expect(page.getByRole("button", { name: "Remove Olive" })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove Finn" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("This is the client's only owner.");
  refuse = false;
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Cancel the invitation to Rita" }).click();
  await dialog.getByRole("button", { name: "Cancel invitation" }).click();
  await expect(dialog).toBeHidden();
  expect(changes.slice(1).map(({ method, path }) => `${method} ${path}`)).toEqual([
    "DELETE /client/users/m-Finn",
    "DELETE /client/users/invitations/m-Rita",
  ]);
});
