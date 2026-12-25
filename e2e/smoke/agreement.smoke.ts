import { expect, test, type BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";

/**
 * Clients accepting their agreement with CTRL, and CTRL publishing its wording.
 * These are the real pages, signed in with a made-up session. The API is made
 * up here, so nothing is saved or sent, and the wording is made up too.
 */
const at = "2026-12-20T10:00:00Z";
const wording = (number: number) => ({ id: `w${number}`, number, body: `Sample wording ${number}\n\n1. The first clause`, publishedAt: at });
const terms = { contractId: "k1", term: 1, tier: "professional", seatCount: 3, annualPricePence: 1_200_000, start: null, end: null };
const acceptance = { id: "a1", wordingNumber: 1, acceptedAt: at, name: "Finn Finance", terms };
const needed = { status: "needed", why: "first", wording: wording(1), terms, shown: "a".repeat(64), acceptances: [], wordings: [] };
const accepted = { status: "accepted", acceptances: [acceptance], wordings: [wording(1)] };
const invoice = (id: string, requestKind: string, subject: string) => ({
  id, requestKind, subject, billingStatus: "invoice_sent", amountDuePence: 1000, currency: "gbp", createdAt: at, items: [], lineItems: [],
});

type Setup = {
  role: string;
  areas?: string[];
  /** Why the client has to accept, if it does. */
  why?: () => string | null;
  contractActive?: boolean;
  read?: Record<string, unknown>;
  change?: (body: any) => { status?: number; body: unknown };
};
async function signIn(context: BrowserContext, baseURL: string, { role, areas = [], why, contractActive = false, read, change }: Setup) {
  const secret = process.env.NEXTAUTH_SECRET;
  test.skip(!secret, "Needs the same NEXTAUTH_SECRET as the server");
  await context.addCookies([
    {
      name: "next-auth.session-token",
      value: await encode({ secret: secret!, token: { sub: "u1", role, totpEnabled: true, lastActivity: Math.floor(Date.now() / 1000) } }),
      url: baseURL,
    },
  ]);
  const changes: any[] = [];
  const answers: Record<string, unknown> = {
    "/auth/session": { user: { id: "u1", email: "me@example.test", role, totpEnabled: true }, expires: "2030-01-01T00:00:00Z" },
    "/user/profile": { id: "u1", hasCompletedEqualityMonitoring: true },
    "/client/access": { data: { membershipId: "m1", isOwner: false, areas } },
    "/client/dashboard": {
      data: {
        summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: null, candidatesToPickUp: null, activeContract: null },
        accessCodes: [], hiringManagers: [], portalUsers: [],
      },
    },
    "/client/entitlements": () => ({
      data: {
        contractActive, agreementNeeded: why?.() ?? null, contract: { seatCount: 3 }, client: {}, platformFeatures: {},
        defaultAssessments: [], additionalAssessments: [], requestableAssessments: [], canRequestUpgrades: contractActive,
      },
    }),
    "/client/upgrade-requests": { data: [] },
    ...read,
  };
  await context.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api", "").replace(/\/$/, "");
    if (request.method() !== "GET") {
      if (!path.endsWith("/agreement")) return route.fulfill({ json: { data: {} } });
      changes.push(request.postDataJSON());
      const answer = change?.(request.postDataJSON()) ?? { body: { data: { accepted: true } } };
      return route.fulfill({ status: answer.status ?? 200, json: answer.body });
    }
    const answer = path in answers ? answers[path] : { data: [] };
    if (typeof answer !== "function") return route.fulfill({ json: answer });
    const { status = 200, ...json } = answer();
    return route.fulfill({ status, json });
  });
  await context.addInitScript(() => localStorage.setItem("ctrl-storage-notice-dismissed-at", new Date().toISOString()));
  return changes;
}

test("a new client reads its agreement, accepts it, then pays", async ({ context, page, baseURL }) => {
  let done = false;
  const changes = await signIn(context, baseURL!, {
    role: "client",
    areas: ["agreement", "billing"],
    why: () => (done ? null : "first"),
    read: {
      "/client/agreement": () => ({ data: done ? accepted : needed }),
      "/client/upgrade-requests": () => ({ data: [invoice("i1", "contract_activation", "Your first year")] }),
    },
    change: () => {
      done = true;
      return { status: 200, body: { data: { accepted: true } } };
    },
  });
  await page.goto("/client-dashboard");
  await expect(page.getByRole("button", { name: "Pay now" })).toHaveCount(0);
  await page.getByRole("link", { name: "Read the agreement" }).click();

  await expect(page.getByText("£12,000.00 a year, charged monthly")).toBeVisible();
  await expect(page.getByText("One year, from the day you pay")).toBeVisible();

  // They can't tick it until they've opened it.
  const accept = page.getByRole("button", { name: "Accept the agreement" });
  const box = page.getByRole("checkbox", { name: "I have read and accept the licensing agreement." });
  await expect(box).toBeDisabled();
  await accept.click();
  await expect(page.getByText("Open the agreement, then tick the box.")).toBeVisible();
  await page.getByRole("button", { name: "Read the licensing agreement" }).click();
  await expect(page.getByRole("dialog").getByText("1. The first clause")).toBeVisible();
  await page.getByRole("button", { name: "Print or save as PDF" }).click();
  await expect(page.frameLocator("iframe[aria-hidden]").getByText("1. The first clause")).toBeAttached();
  await page.getByRole("button", { name: "Close" }).first().click();
  await accept.click();
  await expect(page.getByText("Tick the box to accept the agreement.")).toBeVisible();
  expect(changes).toEqual([]);

  await box.click();
  await accept.click();
  await expect(page.getByText("Accepted by Finn Finance on 20 Dec 2026")).toBeVisible();
  expect(changes).toEqual([{ accepted: true, shown: needed.shown }]);
  await page.getByRole("link", { name: "pay to open your account" }).click();
  await expect(page.getByRole("button", { name: "Pay now" }).first()).toBeVisible();
});

test("someone has to open it and tick again if the agreement changes while they read it", async ({ context, page, baseURL }) => {
  let latest = needed;
  await signIn(context, baseURL!, {
    role: "client",
    areas: ["agreement"],
    why: () => "first",
    read: { "/client/agreement": () => ({ data: latest }) },
    change: () => {
      latest = { ...needed, wording: wording(2), shown: "b".repeat(64) };
      return { status: 409, body: { error: "The agreement has changed since you opened it. Read it again before you accept." } };
    },
  });
  await page.goto("/client-dashboard/agreement");
  const read = page.getByRole("button", { name: "Read the licensing agreement" });
  await read.click();
  await page.getByRole("button", { name: "Close" }).first().click();
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Accept the agreement" }).click();
  await expect(page.getByText("The agreement has changed since you opened it.")).toBeVisible();
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByRole("checkbox")).toBeDisabled();
  await read.click();
  await expect(page.getByText("Sample wording 2")).toBeVisible();
});

test("paying for a year waits for the agreement, and extra seats don't", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, {
    role: "client",
    areas: ["billing"],
    why: () => "renewal",
    contractActive: true,
    read: {
      "/client/upgrade-requests": { data: [invoice("i1", "contract_renewal", "Your next year"), invoice("i2", "client_upgrade", "Two more seats")] },
    },
  });
  await page.goto("/client-dashboard/billing");
  await expect(page.getByText("Your next year with CTRL is ready. Accept the agreement before you pay for it. Someone with Agreement access needs to do this.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Read the agreement" })).toHaveCount(0);
  const ready = page.locator("section", { has: page.getByRole("heading", { name: "Invoices ready to pay" }) }).getByRole("listitem");
  await expect(ready.filter({ hasText: "Your next year" })).toContainText("Accept the agreement first");
  await expect(ready.filter({ hasText: "Your next year" }).getByRole("button")).toHaveCount(0);
  await expect(ready.filter({ hasText: "Two more seats" }).getByRole("button")).toBeVisible();
});

test("there's nothing to accept until CTRL has published something", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, {
    role: "client",
    areas: ["agreement"],
    read: { "/client/agreement": { data: { status: "not_ready", acceptances: [], wordings: [] } } },
  });
  await page.goto("/client-dashboard/agreement");
  await expect(page.getByText("Nothing to accept yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept the agreement" })).toHaveCount(0);
});

test("a hiring manager is told why they can't work", async ({ context, page, baseURL }) => {
  const locked = "This organisation's CTRL account isn't open yet. Someone there needs to accept its agreement with CTRL.";
  await signIn(context, baseURL!, {
    role: "hiring_manager",
    read: { "/hiring-manager/overview": () => ({ status: 403, error: locked }) },
  });
  await page.goto("/hiring-manager-dashboard");
  await expect(page.getByText(locked)).toBeVisible();
});

const clients = [
  { organizationId: "o1", name: "Northshire Control", status: "accepted", latest: acceptance },
  { organizationId: "o2", name: "Southport Rescue", status: "needed", latest: null },
];

test("CTRL is warned who will be locked out before it publishes", async ({ context, page, baseURL }) => {
  let wordings = [{ ...wording(1), publishedBy: "Sam Staff" }];
  const changes = await signIn(context, baseURL!, {
    role: "admin",
    read: { "/admin/agreement": () => ({ data: { wordings, clients } }) },
    change: ({ body }) => {
      wordings = [{ ...wording(2), body, publishedBy: "Sam Staff" }, ...wordings];
      return { status: 200, body: { data: { number: 2, clientsAsked: 2 } } };
    },
  });
  await page.goto("/admin/agreement");
  await expect(page.getByText("Version 1 accepted by Finn Finance on 20 Dec 2026")).toBeVisible();
  const publish = page.getByRole("button", { name: "Publish…" });
  await expect(publish).toBeDisabled();
  await page.getByLabel("The agreement", { exact: true }).fill("Sample wording, changed");
  await publish.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("1 client will be locked out until they accept.")).toBeVisible();
  await expect(dialog.getByText("1 client will be asked to accept the new wording")).toBeVisible();
  expect(changes).toEqual([]);
  await dialog.getByRole("button", { name: "Publish to every client" }).click();
  await expect(page.getByText("Version 2 is published. 2 clients have been asked to accept it.")).toBeVisible();
  await expect(page.getByText(/^Version 2, published/)).toBeVisible();
  expect(changes).toEqual([{ body: "Sample wording, changed", replaces: 1 }]);
});

test("CTRL staff who aren't super admins can read the agreement, not publish it", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, {
    role: "admin_billing",
    read: { "/admin/agreement": { data: { wordings: [{ ...wording(1), publishedBy: null }], clients } } },
  });
  await page.goto("/admin/agreement");
  await expect(page.getByText("1. The first clause")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish…" })).toHaveCount(0);
});
