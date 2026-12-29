import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("CTRL is warned before switching interviews off for a client", async ({ context, page, baseURL }) => {
  const client = {
    id: "o1", name: "Northshire Control", status: "active", seatsUsed: 1, seatsAllowed: 3, primaryContact: "Olive", features: { interviews: true },
    activeContract: { documentId: "k1", status: "active", startDate: null, endDate: null, seatCount: 3, tier: "professional", notes: "" },
  };
  const changes = await signIn(context, baseURL!, { role: "admin", read: (path) => (path === "/admin/upgrades" ? [client] : undefined) });
  await page.goto("/admin/upgrade-requests");
  const row = page.getByText("Interviews with assessors", { exact: true }).locator("xpath=ancestor::div[2]");
  const change = page.getByText("Deactivate Interviews with assessors");
  const warning = page.getByRole("alertdialog", { name: "Turn off interviews for Northshire Control?" });

  await row.getByRole("button", { name: "Remove" }).click();
  await expect(warning).toContainText("including any already booked");
  await expect(warning.getByRole("button", { name: "Keep interviews" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(warning).toHaveCount(0);
  await expect(change).toHaveCount(0);

  await row.getByRole("button", { name: "Remove" }).click();
  await warning.getByRole("button", { name: "Turn off interviews" }).click();
  await expect(change).toBeVisible();
  // It still waits to be approved.
  expect(changes).toEqual([]);
});

test("CTRL can let a client's hiring managers email people they've rejected", async ({ context, page, baseURL }) => {
  const client = {
    id: "o1", name: "Northshire Control", status: "active", seatsUsed: 1, seatsAllowed: 3, primaryContact: "Olive", features: { interviews: true },
    activeContract: { documentId: "k1", status: "active", startDate: null, endDate: null, seatCount: 3, tier: "professional", notes: "" },
  };
  const changes = await signIn(context, baseURL!, { role: "admin", read: (path) => (path === "/admin/upgrades" ? [client] : undefined) });
  await page.goto("/admin/upgrade-requests");
  // It's off to start with.
  const row = page.getByText("Rejection emails from hiring managers", { exact: true }).locator("xpath=ancestor::div[2]");
  await row.getByRole("button", { name: "Activate" }).click();
  await expect(page.getByText("Activate Rejection emails from hiring managers")).toBeVisible();
  await expect(row.getByRole("button", { name: "Remove" })).toBeVisible();
  await page.getByRole("button", { name: "Approve changes" }).click();
  await expect.poll(() => changes.length).toBe(1);
  expect(changes[0]).toMatchObject({ path: "/admin/upgrades", body: { features: { rejectionEmails: true, interviews: true } } });
});
