import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support";

/**
 * The client portal's left column and search. Each person sees only what they
 * can open, and nothing else is asked for. The API is made up here.
 */
const ALL = ["final_candidates", "reports", "team", "billing", "agreement", "activity_log"];
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const passed = (id: string, candidateName: string, days: number) => ({
  documentId: id, candidateName, candidateEmail: `${id}@example.test`, campaignName: "Nights", role: "Call handler",
  steps: [{ step: "passed_on", reason: null, by: "Harry Manager", at: daysAgo(days) }],
});

async function open(page: Page, baseURL: string, areas: string[], { seats = { limit: 3, used: 2, available: 1 }, width = 1440, path = "/client-dashboard" } = {}) {
  const read: string[] = [];
  await signIn(page.context(), baseURL, {
    role: "client",
    read: (asked) => {
      read.push(asked);
      return {
        "/client/access": { membershipId: "m1", isOwner: false, areas },
        "/client/dashboard": {
          summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: areas.includes("team") ? seats : null, candidatesToPickUp: null, activeContract: null },
          accessCodes: [], hiringManagers: [], portalUsers: [],
        },
        "/client/shared-candidates": [passed("a1", "Newer Nadia", 2), passed("a2", "Longest Lou", 12), passed("a3", "Middle Mo", 5), passed("a4", "Fourth Fay", 1)],
        "/client/entitlements": { contractActive: true, contract: { seatCount: 3 }, client: {}, platformFeatures: {}, defaultAssessments: [], additionalAssessments: [], requestableAssessments: [], canRequestUpgrades: true, agreementNeeded: "new_wording" },
        "/client/upgrade-requests": [{ id: "u1", requestNumber: "UPG-1", subject: "One more seat", status: "invoice_sent", billingStatus: "invoice_sent", amountDuePence: 45_000, currency: "gbp", createdAt: daysAgo(1), requestKind: "client_upgrade", upgradeType: "seat_increase", payload: {} }],
      }[asked];
    },
  });
  await page.setViewportSize({ width, height: 1000 });
  await page.goto(path);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Overview" })).toBeVisible();
  return read;
}
const section = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).locator("..").getByRole("region", { name, exact: true });

test("everything that's waiting is in one list, longest first", async ({ page, baseURL }) => {
  await open(page, baseURL!, ALL);
  await expect(page.getByText("Northshire Control").first()).toBeVisible();
  await expect(section(page, "Waiting for you").getByRole("listitem")).toHaveText([/^Agreement to accept/, /^Invoice to pay\s*£450.00/, /^Longest Lou.*12d/, /^Middle Mo.*5d/, /^Newer Nadia.*2d/]);
  await expect(section(page, "Final candidates").getByRole("listitem")).toHaveText(["Passed on4", "Checks in progress0", "Hired0", "Not proceeding0"]);
  await expect(section(page, "Hiring manager seats")).toContainText("2 of 3 seats used");
  await expect(section(page, "Hiring manager seats").getByRole("link", { name: "Invite a hiring manager" })).toBeVisible();
});

test("finance only sees and asks for what's theirs", async ({ page, baseURL }) => {
  const read = await open(page, baseURL!, ["billing", "agreement"]);
  await expect(section(page, "Waiting for you").getByRole("listitem")).toHaveText([/^Agreement to accept/, /^Invoice to pay/]);
  await expect(section(page, "Final candidates")).toHaveCount(0);
  await expect(section(page, "Hiring manager seats")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "More" }).getByRole("link")).toHaveText(["Support", "Agreement", "Billing"]);
  expect(read).not.toContain("/client/shared-candidates");
  expect(read).not.toContain("/client/audit-logs");
});

test("recruitment isn't asked about invoices or the agreement", async ({ page, baseURL }) => {
  const read = await open(page, baseURL!, ["final_candidates"], { path: "/client-dashboard/candidates" });
  await expect(section(page, "Waiting for you").getByRole("listitem")).toHaveCount(3);
  await expect(section(page, "Waiting for you")).not.toContainText(/Invoice|Agreement/);
  expect(read).not.toContain("/client/upgrade-requests");
  expect(read).not.toContain("/client/entitlements");
});

test("there's no invite button once every seat is taken", async ({ page, baseURL }) => {
  await open(page, baseURL!, ["team"], { seats: { limit: 2, used: 2, available: 0 } });
  await expect(section(page, "Hiring manager seats")).toContainText("2 of 2 seats used");
  await expect(section(page, "Hiring manager seats").getByRole("link")).toHaveCount(0);
  await expect(section(page, "Waiting for you")).toHaveCount(0);
});

test("search finds people and pages, but only ones they can open", async ({ page, baseURL }) => {
  await open(page, baseURL!, ["final_candidates"], { path: "/client-dashboard/candidates" });
  await page.getByRole("button", { name: /^Search/ }).click();
  const box = page.getByRole("dialog", { name: "Search" });
  await box.getByRole("combobox").fill("lou");
  await expect(box.getByRole("option")).toHaveText([/^Longest Lou/]);
  await box.getByRole("combobox").fill("billing");
  await expect(box.getByRole("option")).toHaveCount(0);
  await box.getByRole("combobox").fill("lou");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Longest Lou" })).toBeVisible();
});

test("on a phone their main pages are across the top, and the rest in a menu", async ({ page, baseURL }) => {
  await open(page, baseURL!, ["billing", "agreement"], { width: 390 });
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveText(["Overview", "Billing"]);
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.getByText("Client portal")).toBeVisible();
  await menu.getByRole("link", { name: "Agreement", exact: true }).click();
  await expect(page).toHaveURL(/agreement/);
  await expect(menu).toHaveCount(0);
});
