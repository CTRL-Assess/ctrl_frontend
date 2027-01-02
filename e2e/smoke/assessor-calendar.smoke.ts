import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn, type Answer, type Call } from "./support";

/** The assessor's bookings and free times. What the backend refuses is tested there. */
const CAMPAIGNS = [{ id: "c1", title: "Night call handlers", jobRole: "Call handler", location: "Leeds", startDate: "2027-01-05T09:00:00Z", endDate: null }];
const inDays = (days: number, hour = 10) => {
  const date = new Date(Date.now() + days * 86_400_000);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};
const interview = (id: string, candidateName: string, days: number, more = {}) => ({
  id, candidateName, status: "booked", method: "teams", startsAt: inDays(days), endsAt: inDays(days, 11),
  role: "Call handler", campaignTitle: "Night call handlers", location: "Leeds", myStatus: "asked", conducting: [] as string[], waitingForMe: false,
  ...more,
});
type Interview = ReturnType<typeof interview>;

async function open(context: BrowserContext, page: Page, baseURL: string, interviews: Interview[], answers: { plan?: unknown; change?: (call: Call) => Answer | undefined } = {}) {
  const current = { interviews };
  const changes = await signIn(context, baseURL, {
    role: "assessor",
    read: (path) => {
      if (path === "/assessor/campaigns") return CAMPAIGNS;
      if (path === "/assessor/interviews") return current.interviews;
      if (path.startsWith("/assessor/interviews/")) return answers.plan;
    },
    change: answers.change,
  });
  await page.goto("/assessor-dashboard");
  await expect(page.getByRole("list", { name: "Your campaigns" })).toBeVisible();
  return { current, changes };
}
const list = (page: Page, name: string) => page.getByRole("list", { name, exact: true });
const row = (page: Page, name: string) => page.getByRole("listitem", { name: new RegExp(`^${name},`) });

test("interviews are sorted by what the assessor has to do", async ({ context, page, baseURL }) => {
  await open(context, page, baseURL!, [
    interview("i1", "Past Done", -5, { status: "submitted", myStatus: "conducting" }),
    interview("i2", "Past Waiting", -4, { status: "submitted", myStatus: "conducting", waitingForMe: true }),
    interview("i3", "Past Missed", -3, { status: "no_show", myStatus: "conducting" }),
    interview("i4", "Past Unanswered", -2),
    interview("i5", "New One", 3),
    interview("i6", "Mine Soon", 4, { myStatus: "conducting", conducting: ["Ana Assessor", "Ben Assessor"] }),
    interview("i7", "Said No", 5, { myStatus: "not_conducting", method: "phone" }),
    interview("i8", "Let Go", 6, { myStatus: "released", method: "face_to_face", conducting: ["Ana Assessor", "Ben Assessor"] }),
    interview("i9", "Late For", 7, { myStatus: "absent", conducting: ["Ana Assessor"] }),
  ]);
  await expect(list(page, "Are you conducting these?").getByRole("listitem")).toHaveText([/New One.*Microsoft Teams.*Nobody is conducting yet/]);
  await expect(list(page, "Your interviews").getByRole("listitem")).toHaveText([/Mine Soon.*Conducting: Ana Assessor and Ben Assessor/, /Late For.*It started without you\. You can still join\./]);
  await expect(row(page, "Late For").getByRole("button")).toHaveText(["I'm here now"]);
  // A third is up to the hiring manager.
  await expect(row(page, "Let Go")).toContainText("It has enough assessors.");
  await expect(row(page, "Let Go").getByRole("button")).toHaveCount(0);
  await expect(list(page, "Others you could conduct").getByRole("listitem")).toHaveText([/Said No.*Phone/, /Let Go.*Face to face/]);
  await expect(list(page, "Finished").getByRole("listitem")).toHaveText([/Past Missed\s*Didn't attend/, /Past Done\s*Result submitted/]);
  await expect(page.getByText("Past Unanswered")).toHaveCount(0);
  // It needs an answer, so it's at the top and not with the finished ones.
  await expect(list(page, "Do you agree with these results?").getByRole("listitem")).toHaveText([/Past Waiting\s*Needs your view/]);
});

test("an assessor says whether they're conducting, and can change their mind", async ({ context, page, baseURL }) => {
  const { current, changes } = await open(context, page, baseURL!, [interview("i1", "Cara Candidate", 3), interview("i2", "Dan Candidate", 4)], {
    change: ({ path, body }) => {
      const id = path.split("/")[3];
      current.interviews = current.interviews.map((one) =>
        one.id === id ? { ...one, myStatus: body.conducting ? "conducting" : "not_conducting", conducting: body.conducting ? ["Ana Assessor"] : [] } : one,
      );
      return undefined;
    },
  });
  await row(page, "Cara Candidate").getByRole("button", { name: "Conducting", exact: true }).click();
  await expect(list(page, "Your interviews")).toContainText("Cara Candidate");
  await row(page, "Dan Candidate").getByRole("button", { name: "Not conducting" }).click();
  await expect(list(page, "Others you could conduct")).toContainText("Dan Candidate");
  await row(page, "Dan Candidate").getByRole("button", { name: "Conducting", exact: true }).click();
  await expect(list(page, "Your interviews").getByRole("listitem")).toHaveCount(2);
  expect(changes.map(({ method, path, body }) => `${method} ${path} ${body.conducting}`)).toEqual([
    "PUT /assessor/interviews/i1/conducting true",
    "PUT /assessor/interviews/i2/conducting false",
    "PUT /assessor/interviews/i2/conducting true",
  ]);
});

test("a refusal is shown on the interview it's about", async ({ context, page, baseURL }) => {
  await open(context, page, baseURL!, [interview("i1", "Cara Candidate", 3)], {
    change: () => ({ status: 409, body: { error: "There's another interview in their calendar at that time." } }),
  });
  await row(page, "Cara Candidate").getByRole("button", { name: "Conducting", exact: true }).click();
  await expect(row(page, "Cara Candidate").getByRole("alert")).toHaveText("There's another interview in their calendar at that time.");
});

test("someone conducting can add the Teams link, and leave before the day", async ({ context, page, baseURL }) => {
  const { current, changes } = await open(context, page, baseURL!, [interview("i1", "Cara Candidate", 3, { myStatus: "conducting", conducting: ["Ana Assessor"] })], {
    plan: { method: "teams", details: { adjustment: "Extra time to answer" } },
    change: ({ path, body }) => {
      if (path.endsWith("join-url") && !body.joinUrl.includes("teams.microsoft.com")) return { status: 400, body: { error: "Request validation failed" } };
      if (path.endsWith("conducting")) current.interviews = [];
      return undefined;
    },
  });
  await row(page, "Cara Candidate").getByRole("button", { name: "Details" }).click();
  const cara = page.getByRole("dialog", { name: "Cara Candidate" });
  await expect(cara.getByText("Extra time to answer")).toBeVisible();
  await cara.getByLabel("Teams meeting link").fill("https://example.test/meeting");
  await cara.getByRole("button", { name: "Save link" }).click();
  await expect(cara.getByRole("alert")).toContainText("That isn't a Microsoft Teams meeting link.");
  await cara.getByLabel("Teams meeting link").fill("https://teams.microsoft.com/l/meetup-join/1");
  await cara.getByRole("button", { name: "Save link" }).click();
  await expect(cara.getByRole("link", { name: "Open the Teams meeting" })).toHaveAttribute("href", "https://teams.microsoft.com/l/meetup-join/1");

  await cara.getByRole("button", { name: "I can't make it" }).click();
  const leaving = page.getByRole("alertdialog", { name: "Leave this interview?" });
  await expect(leaving).toContainText("It stays booked. Nobody else is conducting it yet.");
  // Staying sends nothing, and goes back to the details.
  await leaving.getByRole("button", { name: "Stay" }).click();
  await expect(cara).toBeVisible();
  expect(changes.filter(({ path }) => path.endsWith("conducting"))).toEqual([]);
  await cara.getByRole("button", { name: "I can't make it" }).click();
  await leaving.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(cara).toHaveCount(0);
  await expect(page.getByText("No interviews booked")).toBeVisible();
  expect(changes.at(-1)).toEqual({ method: "PUT", path: "/assessor/interviews/i1/conducting", body: { conducting: false } });
});

test("someone can't leave on the day, or see an address before saying yes", async ({ context, page, baseURL }) => {
  const soon = { startsAt: new Date(Date.now() + 1000).toISOString(), endsAt: new Date(Date.now() + 3_600_000).toISOString() };
  await open(context, page, baseURL!, [
    interview("i1", "Today Candidate", 0, { ...soon, myStatus: "conducting", conducting: ["Ana Assessor"], method: "face_to_face" }),
    interview("i2", "Asked Candidate", 3),
  ], { plan: { method: "face_to_face", details: { address: "1 Station Road, Leeds" } } });
  await expect(row(page, "Today Candidate")).toContainText("Today");
  await expect(row(page, "Asked Candidate").getByRole("button", { name: "Details" })).toHaveCount(0);
  await row(page, "Today Candidate").getByRole("button", { name: "Details" }).click();
  const today = page.getByRole("dialog", { name: "Today Candidate" });
  await expect(today).toContainText("1 Station Road, Leeds");
  await expect(today).toContainText("ask the hiring manager to take you off");
  await expect(today.getByRole("button", { name: "I can't make it" })).toHaveCount(0);
});

test.describe("when an assessor is free", () => {
  const span = (id: string, startsAt: string, endsAt: string) => ({ id, startsAt, endsAt });
  async function openTimes(context: BrowserContext, page: Page, baseURL: string, change?: (call: Call) => Answer | undefined, named: unknown[] = []) {
    const changes = await signIn(context, baseURL, {
      role: "assessor",
      read: (path) => {
        if (path === "/assessor/campaigns") return CAMPAIGNS;
        if (path === "/assessor/interviews") return [];
        return { minutes: 45, gapMinutes: 15, noticeHours: 24, times: [], named };
      },
      change,
    });
    await page.goto("/assessor-dashboard");
    await page.getByRole("link", { name: "Set when you're free for Night call handlers" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "When you're free" })).toBeVisible();
    return changes;
  }

  test("is added by the day, shown in UK time, and removed", async ({ context, page, baseURL }) => {
    // The clocks go forward between these two, so 9 in the morning is 09:00 and then 08:00 UTC.
    const saved = { minutes: 45, gapMinutes: 15, noticeHours: 24, named: [], times: [span("t1", "2027-03-22T09:00:00Z", "2027-03-22T12:00:00Z"), span("t2", "2027-03-22T13:00:00Z", "2027-03-22T17:00:00Z"), span("t3", "2027-03-29T08:00:00Z", "2027-03-29T11:00:00Z")] };
    const changes = await openTimes(context, page, baseURL!, ({ method }) => ({
      body: { data: method === "DELETE" ? { ...saved, times: saved.times.slice(1) } : saved },
    }));
    await expect(page.getByText("For Night call handlers.")).toBeVisible();
    await expect(page.getByText("Interviews take 45 minutes, with 15 minutes after each.")).toBeVisible();
    await expect(page.getByText("You haven't added any.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add this time" })).toBeDisabled();
    await page.getByLabel("Date").fill("2027-03-22");
    await page.getByLabel("From").fill("12:00");
    await page.getByLabel("To", { exact: true }).fill("11:00");
    await expect(page.getByText("The end has to be after the start.")).toBeVisible();
    await page.getByLabel("From").fill("09:00");
    await page.getByLabel("To", { exact: true }).fill("12:00");
    await page.getByLabel("Repeat").click();
    await page.getByRole("option", { name: "Every week for 2 weeks" }).click();
    await page.getByRole("button", { name: "Add this time" }).click();
    await expect(list(page, "Monday 22 March 2027").getByRole("listitem")).toHaveText([/09:00 to 12:00/, /13:00 to 17:00/]);
    await expect(list(page, "Monday 29 March 2027").getByRole("listitem")).toHaveText([/09:00 to 12:00/]);
    await page.getByRole("button", { name: "Remove Monday 22 March 2027, 09:00 to 12:00" }).click();
    await expect(list(page, "Monday 22 March 2027").getByRole("listitem")).toHaveCount(1);
    expect(changes).toEqual([
      { method: "POST", path: "/assessor/campaigns/c1/availability", body: { date: "2027-03-22", from: "09:00", to: "12:00", weeks: 2 } },
      { method: "DELETE", path: "/assessor/campaigns/c1/availability/t1", body: null },
    ]);
  });

  test("includes what the hiring manager put them down for, which they can drop", async ({ context, page, baseURL }) => {
    const named = [{ ...span("n1", "2027-03-22T09:00:00Z", "2027-03-22T11:00:00Z"), others: ["Ben Assessor", "Cat Assessor"] }];
    const changes = await openTimes(context, page, baseURL!, () => ({ body: { data: { minutes: 45, gapMinutes: 15, noticeHours: 24, times: [], named: [] } } }), named);
    const row = page.getByRole("listitem", { name: "Monday 22 March 2027, 09:00 to 11:00" });
    await expect(row).toContainText("With Ben Assessor and Cat Assessor");
    await row.getByRole("button", { name: "I can't do this" }).click();
    const asking = page.getByRole("alertdialog", { name: "Tell the hiring manager you can't do this?" });
    await expect(asking).toContainText("Any interviews already booked with you stay yours.");
    await asking.getByRole("button", { name: "Cancel" }).click();
    expect(changes).toEqual([]);
    await row.getByRole("button", { name: "I can't do this" }).click();
    await asking.getByRole("button", { name: "Tell them" }).click();
    await expect(row).toHaveCount(0);
    await expect(page.getByText("Done. The hiring manager has been told.")).toBeVisible();
    expect(changes).toEqual([{ method: "DELETE", path: "/assessor/campaigns/c1/named-times/n1", body: null }]);
  });

  test("keeps what was typed when it's refused, and saves the notice they need", async ({ context, page, baseURL }) => {
    const changes = await openTimes(context, page, baseURL!, ({ path }) =>
      path.endsWith("/notice")
        ? { body: { data: { minutes: 45, gapMinutes: 15, noticeHours: 72, times: [], named: [] } } }
        : { status: 409, body: { error: "You're already free then on 22 March." } },
    );
    await page.getByLabel("Date").fill("2027-03-22");
    await page.getByRole("button", { name: "Add this time" }).click();
    await expect(page.getByText("You're already free then on 22 March.")).toBeVisible();
    await expect(page.getByLabel("Date")).toHaveValue("2027-03-22");
    await page.getByLabel("Notice you need").click();
    await page.getByRole("option", { name: "3 days" }).click();
    await expect(page.getByLabel("Notice you need")).toHaveText("3 days");
    expect(changes.at(-1)).toEqual({ method: "PUT", path: "/assessor/campaigns/c1/notice", body: { hours: 72 } });
  });
});
