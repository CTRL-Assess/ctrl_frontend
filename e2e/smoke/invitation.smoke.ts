import { expect, test, type Page } from "@playwright/test";

/**
 * The page an emailed invitation opens. The API is made up here, so no account
 * is ever checked or created.
 */
const TOKEN = "t".repeat(43);
const EMAIL = "casey@example.test";
const LINK = `/auth/accept-invitation?type=candidate&token=${TOKEN}&email=${encodeURIComponent(EMAIL)}`;

type Account = { hasAccount: boolean; hasName: boolean } | null;

async function open(page: Page, options: { account?: Account; signedInAs?: string } = {}) {
  const asked: unknown[] = [];
  const accepted: unknown[] = [];
  await page.route("**/api/auth/session", (route) =>
    options.signedInAs
      ? route.fulfill({ json: { user: { email: options.signedInAs } } })
      : route.fulfill({ status: 401, json: { error: "Unauthorised" } }),
  );
  await page.route("**/api/onboarding/account-status", (route) => {
    asked.push(route.request().postDataJSON());
    return options.account
      ? route.fulfill({ json: { data: options.account } })
      : route.fulfill({ status: 400, json: { error: "We couldn't check this invitation" } });
  });
  await page.route("**/api/assignments/invitations/accept", (route) => {
    accepted.push(route.request().postDataJSON());
    return route.fulfill({ json: { data: { redirectPath: "/privacy" } } });
  });
  await page.goto(LINK);
  return { asked, accepted };
}

const name = (page: Page) => page.getByLabel("Your name");
const confirm = (page: Page) => page.getByLabel("Confirm password");

test("someone with an account only needs their password", async ({ page }) => {
  const { asked } = await open(page, { account: { hasAccount: true, hasName: true } });
  await expect(page.getByText("Sign in to accept your invitation")).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Invited email address")).toHaveValue(EMAIL);
  await expect(name(page)).toHaveCount(0);
  await expect(confirm(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Need to create a password instead?" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign in and accept invitation" })).toBeEnabled();
  expect(asked).toEqual([{ type: "candidate", token: TOKEN, email: EMAIL }]);
});

test("someone new makes a password and gives their name", async ({ page }) => {
  await open(page, { account: { hasAccount: false, hasName: false } });
  await expect(name(page)).toBeVisible();
  await expect(confirm(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account and accept" })).toBeEnabled();
  await expect(page.getByRole("button", { name: /Already have an account/ })).toHaveCount(0);
});

test("an account with no name saved is asked for one", async ({ page }) => {
  await open(page, { account: { hasAccount: true, hasName: false } });
  await expect(page.getByText("Sign in to accept your invitation")).toBeVisible();
  await expect(name(page)).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
});

test("they can still choose when we can't check", async ({ page }) => {
  await open(page, { account: null });
  await expect(confirm(page)).toBeVisible();
  await page.getByRole("button", { name: "Already have an account? Sign in to accept" }).click();
  await expect(page.getByLabel("Existing password")).toBeVisible();
  await expect(name(page)).toHaveCount(0);
});

test("someone already signed in goes straight through", async ({ page }) => {
  const { asked, accepted } = await open(page, { signedInAs: EMAIL });
  await page.waitForURL("**/privacy");
  expect(accepted).toHaveLength(1);
  expect(asked).toHaveLength(0);
});
