import { expect, test } from "@playwright/test";
import { signIn, type Answer, type Call } from "./support";

/**
 * CTRL choosing how long to keep candidates' records. These are the real pages,
 * signed in with a made-up session. The API is made up here, so nothing is
 * saved or deleted.
 */
const PATH = "/admin/old-records";
const setting = (row = {}) => ({ id: "s1", on: true, months: 12, reason: "Agreed with clients", setBy: "Sam Staff", setAt: "2026-12-20T10:00:00Z", ...row });
type Data = { setting: ReturnType<typeof setting> | null; due: number | null };

function ctrl(first: Data, older: (months: number) => number, refuse?: () => Answer | undefined) {
  let now = first;
  let saves = 1;
  return {
    role: "admin" as const,
    set: (next: Data) => (now = next),
    read: (path: string, query: URLSearchParams) => {
      if (path !== PATH) return undefined;
      const months = query.get("months");
      return months ? { ...now, due: older(Number(months)) } : now;
    },
    change: ({ path, body }: Call): Answer | undefined => {
      if (path !== PATH) return undefined;
      const refused = refuse?.();
      if (refused) return refused;
      const { keep } = body;
      saves += 1;
      now = {
        setting: setting({ id: `s${saves}`, ...(keep ?? { ...now.setting, id: `s${saves}` }), on: Boolean(keep) }),
        due: older(keep?.months ?? now.setting!.months),
      };
      return { body: { data: now } };
    },
  };
}

test("deleting old records is off until CTRL turns it on, after seeing how many would go", async ({ context, page, baseURL }) => {
  const changes = await signIn(context, baseURL!, ctrl({ setting: null, due: null }, (months) => (months >= 24 ? 0 : 1_250)));
  await page.goto(PATH);
  await expect(page.getByRole("heading", { name: "Old records aren't being deleted" })).toBeVisible();
  await expect(page.getByText("Nobody has turned this on yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn off" })).toHaveCount(0);

  const months = page.getByLabel("Months to keep records");
  const turnOn = page.getByRole("button", { name: "Turn on" });
  for (const wrong of ["", "0", "121", "1.5"]) {
    await months.fill(wrong);
    await turnOn.click();
    await expect(page.getByText("Enter a whole number of months, from 1 to 120.")).toBeVisible();
  }
  await months.fill("12");
  await turnOn.click();
  await expect(page.getByText("Say why you chose this long.")).toBeVisible();
  await page.getByLabel("Why this long?").fill("  Agreed with clients ");

  await turnOn.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Delete records after 12 months?")).toBeVisible();
  await expect(dialog.getByText("1,250 records are older than 12 months. They will be deleted overnight, and can't be brought back.")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(changes).toEqual([]);

  // What they typed is still there, so they can try a different number.
  await months.fill("24");
  await turnOn.click();
  await expect(dialog.getByText("No records are older than 24 months yet.")).toBeVisible();
  await dialog.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("Records are now deleted after 24 months.")).toBeVisible();
  await expect(page.getByText("Set by Sam Staff on 20 Dec 2026.")).toBeVisible();
  expect(changes.map(({ method, body }) => [method, body])).toEqual([["PUT", { keep: { months: 24, reason: "Agreed with clients" }, replaces: null }]]);
});

test("CTRL can turn it off straight away", async ({ context, page, baseURL }) => {
  const changes = await signIn(context, baseURL!, ctrl({ setting: setting({ months: 1 }), due: 1 }, () => 1));
  await page.goto(PATH);
  await expect(page.getByRole("heading", { name: "Records are deleted after 1 month" })).toBeVisible();
  await expect(page.getByText("1 record is older than 1 month. It will be deleted overnight, and can't be brought back.")).toBeVisible();
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Deletion is off. Nothing more will be deleted.")).toBeVisible();
  await expect(page.getByText("Turned off by Sam Staff on 20 Dec 2026.")).toBeVisible();
  await expect(page.getByLabel("Months to keep records")).toHaveValue("1");
  expect(changes[0]!.body).toEqual({ keep: null, replaces: "s1" });
});

test("someone is told if a colleague changed it first, and sees what they set", async ({ context, page, baseURL }) => {
  const api = ctrl({ setting: setting(), due: 0 }, () => 0, () => {
    api.set({ setting: setting({ id: "s9", months: 36, setBy: "Kim Colleague" }), due: 0 });
    return { status: 409, body: { error: "Someone else has just changed this. Check what they set first." } };
  });
  await signIn(context, baseURL!, api);
  await page.goto(PATH);
  await page.getByLabel("Months to keep records").fill("6");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Someone else has just changed this. Check what they set first.")).toBeVisible();
  await expect(page.getByText("Set by Kim Colleague on 20 Dec 2026.")).toBeVisible();
  await expect(page.getByLabel("Months to keep records")).toHaveValue("36");
});

test("what they typed is kept if it can't be saved", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, ctrl({ setting: null, due: null }, () => 0, () => ({ status: 500, body: { error: "The change could not be saved" } })));
  await page.goto(PATH);
  await page.getByLabel("Months to keep records").fill("18");
  await page.getByLabel("Why this long?").fill("Agreed with clients");
  await page.getByRole("button", { name: "Turn on" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("The change could not be saved")).toBeVisible();
  await expect(page.getByLabel("Months to keep records")).toHaveValue("18");
  await expect(page.getByLabel("Why this long?")).toHaveValue("Agreed with clients");
});

test("only CTRL's main administrators can open it", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, { ...ctrl({ setting: setting(), due: 0 }, () => 0), role: "admin_billing" });
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: "Deleting old records" })).toHaveCount(0);
  await page.goto(PATH);
  await expect(page.getByLabel("Months to keep records")).toHaveCount(0);
});

test("a campaign still counts people whose records were deleted", async ({ context, page, baseURL }) => {
  const campaign = {
    id: "k1", documentId: "k1", name: "Nights", role: "Call handler", status: "Live", deliveryMode: "In-person", candidateCount: 5, sessions: 0, assessmentStack: [],
    nextMilestone: "", startDate: "05 Jan 2027, 09:00", endDate: "No end date", location: "Leeds", linkedAssessmentSlugs: [], assessmentSessions: [], access: "owner",
    expectedCandidates: 5, joinedCandidates: [], deletedCandidates: 4,
  };
  await signIn(context, baseURL!, {
    role: "hiring_manager",
    read: (path) => {
      if (path.endsWith("/overview")) return { campaigns: [campaign], campaignDetails: [campaign], sessions: [] };
      if (path.endsWith("/campaigns/k1")) return campaign;
      if (path.endsWith("/team")) return { access: "owner", owner: null, helpers: [], available: [], interviews: null };
      return undefined;
    },
  });
  await page.goto("/hiring-manager-dashboard/campaigns/k1");
  await expect(page.getByText("of 5 expected, 4 since deleted")).toBeVisible();
  await page.goto("/hiring-manager-dashboard/campaigns/k1?tab=candidates");
  await expect(page.getByText("4 older records have been deleted.")).toBeVisible();
  await expect(page.getByText("No records left")).toBeVisible();
});
