import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn, type Answer, type Call } from "./support";

/**
 * The candidate booking an interview, and finding out how to join it. These are
 * the real pages, signed in with a made-up session. The API is made up here, so
 * nothing is saved or sent.
 */
const HOUR = 3_600_000;
const from = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const slot = (startsAt: string) => ({ startsAt, endsAt: new Date(Date.parse(startsAt) + 0.75 * HOUR).toISOString() });
/** The first two are at 10:00 and 11:00 in January, the last at 10:00 in July. */
const TIMES = ["2030-01-10T10:00:00Z", "2030-01-10T11:00:00Z", "2030-07-11T09:00:00Z"].map(slot);
const PATH = "/candidate/interviews";

const interview = (more: Record<string, unknown> = {}) => ({
  id: "i1", status: "to_book", method: "teams", startsAt: null as string | null, endsAt: null as string | null, minutes: 45,
  role: "Call handler", organizationName: "Riverside Control", joinUrl: null, address: null, phone: null, changeRequested: false, ...more,
});
const booked = (more: Record<string, unknown> = {}) => interview({ status: "booked", ...slot(TIMES[1]!.startsAt), ...more });

type Setup = { interviews: ReturnType<typeof interview>[]; times?: typeof TIMES; change?: (call: Call) => Answer | undefined };

async function openInterviews(context: BrowserContext, page: Page, baseURL: string, setup: Setup, path = "/candidate-dashboard/interviews") {
  const now = { times: TIMES, ...setup };
  const changes = await signIn(context, baseURL, {
    role: "candidate",
    read: (asked) => (asked === PATH ? now.interviews : asked.endsWith("/times") ? now.times : undefined),
    change: (call) => {
      const answer = setup.change?.(call);
      if (answer) return answer;
      const [current] = now.interviews;
      if (call.path.endsWith("/booking")) now.interviews = [{ ...current!, status: "booked", ...slot(call.body.startsAt), phone: call.body.phone ?? null, changeRequested: false }];
      if (call.path.endsWith("/change-request")) now.interviews = [{ ...current!, changeRequested: true }];
      return undefined;
    },
  });
  await page.goto(path);
  return { now, changes, main: page.locator("#main-content") };
}

test("they choose a day and a time, and see how to join", async ({ context, page, baseURL }) => {
  const { now, changes, main } = await openInterviews(context, page, baseURL!, { interviews: [interview()] });
  await expect(main.getByText("Riverside Control would like to interview you on Microsoft Teams. It takes about 45 minutes")).toBeVisible();
  await expect(main.getByRole("radio", { name: "Thu 10 Jan 2 times" })).toBeChecked();
  await expect(main.getByRole("button", { name: "Book this time" })).toHaveCount(0);
  // Always UK time, in summer too.
  await main.getByText("Thu 11 Jul").click();
  await expect(main.getByRole("group", { name: "Choose a time on Thursday 11 July 2030" }).getByRole("radio")).toHaveCount(1);
  await expect(main.getByRole("radio", { name: "10:00" })).toBeVisible();
  await main.getByText("Thu 10 Jan").click();
  await main.getByText("11:00", { exact: true }).click();
  await expect(main.getByText("Thursday 10 January 2030, 11:00 to 11:45")).toBeVisible();
  await main.getByRole("button", { name: "Book this time" }).click();

  await expect(main.getByRole("status").filter({ hasText: "Your interview is booked." })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Call handler" })).toBeFocused();
  await expect(main).toContainText("11:00 to 11:45, UK time");
  await expect(main).toContainText("The link to join will be here before your interview.");
  expect(changes).toEqual([{ method: "PUT", path: `${PATH}/i1/booking`, body: { startsAt: TIMES[1]!.startsAt } }]);

  now.interviews = [booked({ joinUrl: "https://teams.microsoft.com/l/made-up" })];
  await page.reload();
  await expect(main.getByRole("link", { name: /Join on Microsoft Teams/ })).toHaveAttribute("href", "https://teams.microsoft.com/l/made-up");
});

test("a time someone else just took is refused, and what's left is shown", async ({ context, page, baseURL }) => {
  const { now, main } = await openInterviews(context, page, baseURL!, {
    interviews: [interview()],
    change: () => {
      now.times = [TIMES[0]!];
      return { status: 409, body: { error: "That time has just gone. Please choose another." } };
    },
  });
  await main.getByText("11:00", { exact: true }).click();
  await main.getByRole("button", { name: "Book this time" }).click();
  await expect(main.getByRole("alert")).toHaveText("That time has just gone. Please choose another.");
  await expect(main.getByText("11:00", { exact: true })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Book this time" })).toHaveCount(0);
});

test("a phone interview needs their number, which they can change", async ({ context, page, baseURL }) => {
  const { changes, main } = await openInterviews(context, page, baseURL!, { interviews: [interview({ method: "phone" })] });
  await main.getByText("10:00", { exact: true }).click();
  await main.getByRole("button", { name: "Book this time" }).click();
  await expect(main.getByRole("alert")).toHaveText("Enter a phone number, such as 07700 900123.");
  await main.getByLabel("Your phone number").fill("07700 900123");
  await main.getByRole("button", { name: "Book this time" }).click();
  await expect(main).toContainText("They'll call you on 07700 900123.");
  await main.getByRole("button", { name: "Change number" }).click();
  await main.getByLabel("Your phone number").fill("07700 900456");
  await main.getByRole("button", { name: "Save number" }).click();
  await expect(main).toContainText("They'll call you on 07700 900456.");
  const startsAt = TIMES[0]!.startsAt;
  expect(changes.map(({ body }) => body)).toEqual([{ startsAt, phone: "07700 900123" }, { startsAt, phone: "07700 900456" }]);
});

test("they can say none of the times suit, and still book one", async ({ context, page, baseURL }) => {
  const { changes, main } = await openInterviews(context, page, baseURL!, { interviews: [interview()] });
  await main.getByRole("button", { name: "None of these times suit me" }).click();
  await expect(main.getByRole("button", { name: "Send" })).toBeDisabled();
  await main.getByLabel("When are you free?").fill("After 5 on weekdays");
  await main.getByRole("button", { name: "Send" }).click();
  await expect(main).toContainText("We'll email you when you can choose again. You can still book one of these.");
  await expect(main.getByRole("button", { name: "None of these times suit me" })).toHaveCount(0);
  await expect(main.getByRole("group", { name: "Choose a day" })).toBeVisible();
  expect(changes).toEqual([{ method: "POST", path: `${PATH}/i1/change-request`, body: { note: "After 5 on weekdays" } }]);
});

test("they can say they can't make the time they booked, and it stays booked", async ({ context, page, baseURL }) => {
  const { main } = await openInterviews(context, page, baseURL!, { interviews: [booked({ method: "face_to_face", address: "1 Made-up Road, Leeds" })] });
  await expect(main).toContainText("1 Made-up Road, Leeds");
  await main.getByRole("button", { name: "I can't make this time" }).click();
  await expect(main).toContainText("Your interview stays booked until they let you choose another time.");
  await main.getByLabel("When are you free?").fill("Any morning");
  await main.getByRole("button", { name: "Send" }).click();
  await expect(main).toContainText("It stays booked until they let you choose another.");
  await expect(main).toContainText("Thursday 10 January 2030");
  await expect(main.getByRole("button", { name: "I can't make this time" })).toHaveCount(0);
});

test("with no times to choose from, they can say when they're free", async ({ context, page, baseURL }) => {
  const { main } = await openInterviews(context, page, baseURL!, { interviews: [interview()], times: [] });
  await expect(main).toContainText("There are no times to choose from at the moment.");
  await expect(main.getByRole("button", { name: "None of these times suit me" })).toBeVisible();
});

test("afterwards they only learn that it's done", async ({ context, page, baseURL }) => {
  const past = (hours: number) => ({ startsAt: from(-hours), endsAt: from(-hours + 0.75) });
  const { main } = await openInterviews(context, page, baseURL!, {
    interviews: [
      booked({ id: "late", role: "Just ended", ...past(4), joinUrl: "https://teams.microsoft.com/l/old" }),
      interview({ id: "done", role: "Handed in", status: "done", ...past(48) }),
      interview({ id: "missed", role: "Not there", status: "missed", ...past(72) }),
      booked({ id: "now", role: "Still to come", ...past(0.25), joinUrl: "https://teams.microsoft.com/l/now" }),
    ],
  });
  await expect(main.getByRole("heading", { level: 2 })).toHaveText(["Still to come", "Just ended", "Handed in", "Not there"]);
  await expect(main.getByText("This interview is done. The hiring team will be in touch.")).toHaveCount(2);
  await expect(main.getByText("You were marked as not there.")).toHaveCount(1);
  // One that has started can be joined, but not moved.
  await expect(main.getByRole("link", { name: /Join on Microsoft Teams/ })).toHaveCount(1);
  await expect(main.getByRole("button", { name: "I can't make this time" })).toHaveCount(0);
});

test("the first page points to an interview, and says nothing without one", async ({ context, page, baseURL }) => {
  const { now, main } = await openInterviews(context, page, baseURL!, { interviews: [interview()] }, "/candidate-dashboard");
  const menu = page.getByRole("link", { name: "Interviews", exact: true });
  await expect(menu).toBeVisible();
  await expect(main).toContainText("Riverside Control would like to interview you for Call handler.");
  await main.getByRole("link", { name: "Choose a time" }).click();
  await expect(page).toHaveURL(/\/candidate-dashboard\/interviews/);

  now.interviews = [];
  await page.goto("/candidate-dashboard");
  await expect(page.getByRole("link", { name: "My assessments", exact: true })).toBeVisible();
  await expect(menu).toHaveCount(0);
  await expect(main.getByText("would like to interview you")).toHaveCount(0);
});

test("the email's link asks them to sign in, then works on a phone", async ({ context, page, baseURL }) => {
  await page.goto("/candidate-dashboard/interviews");
  await expect(page).toHaveURL(/\/auth\/login\?callbackUrl=%2Fcandidate-dashboard%2Finterviews/);

  await page.setViewportSize({ width: 360, height: 740 });
  const many = Array.from({ length: 11 }, (_, index) => slot(`2030-01-${10 + index}T10:00:00Z`));
  const { main } = await openInterviews(context, page, baseURL!, { interviews: [interview({ method: "phone" })], times: many });
  const days = main.getByRole("group", { name: "Choose a day" }).getByRole("radio");
  await expect(days).toHaveCount(8);
  await main.getByRole("button", { name: "Show 3 more days" }).click();
  await expect(days).toHaveCount(11);
  await main.getByText("Sun 20 Jan").click();
  await main.getByText("10:00", { exact: true }).click();
  await main.getByLabel("Your phone number").fill("07700 900123");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await main.getByRole("button", { name: "Book this time" }).click();
  await expect(main).toContainText("Sunday 20 January 2030");
});
