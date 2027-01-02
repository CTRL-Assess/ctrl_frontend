import { expect, test, type Page } from "@playwright/test";
import { signIn, type Answer } from "./support";

/** What someone with several roles is asked when they sign in, and in their profile. */
const ORG = { organizationId: "o1", organizationName: "Northshire Control" };
const HM = { id: "11111111-1111-4111-8111-111111111111", portalRole: "hiring_manager", kind: "hiring_manager", ...ORG };
const OWNER = { id: "22222222-2222-4222-8222-222222222222", portalRole: "client", kind: "owner", ...ORG };
const FINANCE = { ...OWNER, id: "33333333-3333-4333-8333-333333333333", kind: "finance", organizationName: "Southport Rescue" };
const ASSESSOR = { id: "44444444-4444-4444-8444-444444444444", portalRole: "assessor", kind: "assessor", ...ORG };

async function open(page: Page, baseURL: string, path: string, { roles = [ASSESSOR, FINANCE, HM, OWNER] as object[], opensFirst = null as string | null, answer = undefined as ((body: any) => Answer | undefined) | undefined } = {}) {
  const sent: object[] = [];
  let saved = opensFirst;
  await signIn(page.context(), baseURL, {
    role: "client",
    user: { hasSeveralRoles: true, roleId: OWNER.id },
    read: (asked) => (asked === "/user/roles" ? { current: OWNER.id, opensFirst: saved, roles } : undefined),
    change: ({ method, path: to, body }) => {
      if (to !== "/user/roles") return undefined;
      const refused = answer?.(body);
      if (refused) return refused;
      sent.push({ method, ...body });
      if (method === "PUT") saved = body.opensFirst;
      return undefined;
    },
  });
  await page.route((url) => url.pathname === "/dashboard", (route) => route.fulfill({ contentType: "text/html", body: "<h1>Their portal</h1>" }));
  await page.goto(path);
  return sent;
}
const arrived = (page: Page) => expect(page.getByRole("heading", { name: "Their portal" })).toBeVisible();

test("they choose where to go, with their first role ready", async ({ page, baseURL }) => {
  const sent = await open(page, baseURL!, "/auth/choose-portal");
  await expect(page.getByRole("radio")).toHaveCount(4);
  for (const [index, name] of [/^Account Panel Owner · Northshire Control$/, /^Hiring manager Northshire Control$/, /^Account Panel Finance · Southport Rescue$/, /^Assessor Northshire Control$/].entries()) {
    await expect(page.getByRole("radio").nth(index)).toHaveAccessibleName(name);
  }
  await expect(page.getByRole("radio").first()).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Always open this when I sign in/ })).not.toBeChecked();
  await page.getByText("Assessor").click();
  await page.getByRole("button", { name: "Continue" }).click();
  await arrived(page);
  expect(sent).toEqual([{ method: "POST", roleId: ASSESSOR.id }]);
});

test("they can have the same one open every time", async ({ page, baseURL }) => {
  const sent = await open(page, baseURL!, "/auth/choose-portal");
  await page.getByText("Hiring manager").click();
  await page.getByRole("checkbox", { name: /Always open this/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await arrived(page);
  expect(sent).toEqual([{ method: "PUT", opensFirst: HM.id }, { method: "POST", roleId: HM.id }]);
});

test("the role they're in already needs no switch", async ({ page, baseURL }) => {
  const sent = await open(page, baseURL!, "/auth/choose-portal");
  await page.getByRole("button", { name: "Continue" }).click();
  await arrived(page);
  expect(sent).toEqual([]);
});

test("if it can't be saved they're told, and can still go in", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/auth/choose-portal", { answer: (body) => ("opensFirst" in body ? { status: 503, body: { error: "We couldn't save your choice" } } : undefined) });
  await page.getByRole("checkbox", { name: /Always open this/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "We couldn't save your choice" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Always open this/ }).uncheck();
  await page.getByRole("button", { name: "Continue" }).click();
  await arrived(page);
});

test("with one role there's nothing to choose", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/auth/choose-portal", { roles: [OWNER] });
  await arrived(page);
});

test("their profile changes it, or goes back to asking", async ({ page, baseURL }) => {
  const sent = await open(page, baseURL!, "/profile", { opensFirst: HM.id });
  const choices = page.getByRole("radiogroup", { name: "What opens when you sign in" });
  await expect(choices.getByRole("radio")).toHaveCount(5);
  await expect(choices.getByRole("radio", { name: "Hiring manager" })).toBeChecked();
  await choices.getByText("Assessor").click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(choices.getByRole("radio", { name: "Assessor" })).toBeChecked();
  await choices.getByText("Ask me each time").click();
  await expect(choices.getByRole("radio", { name: "Ask me each time" })).toBeChecked();
  await expect.poll(() => sent).toEqual([{ method: "PUT", opensFirst: ASSESSOR.id }, { method: "PUT", opensFirst: null }]);
});

test("someone with one role isn't asked in their profile", async ({ page, baseURL }) => {
  await signIn(page.context(), baseURL!, { role: "client", read: () => undefined });
  await page.goto("/profile");
  await expect(page.getByText("About you")).toBeVisible();
  await expect(page.getByText("When you sign in")).toHaveCount(0);
});
