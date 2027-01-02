import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { signIn, type Answer, type Call } from "./support";

/**
 * Two assessors fill in one interview, each signed in on their own screen. A
 * small stand-in keeps the shared record: the real rules, and who's allowed,
 * are tested in the backend. The questions are made up.
 */
const AREAS = ["Stays calm", "Listens", "Decides", "Shows care", "Works as a team"].map((title, index) => ({
  id: `a${index + 1}`,
  kind: index > 2 ? "value" : "competency",
  title,
  level: index > 2 ? null : 2,
}));
const QUESTIONS = {
  candidateOnly: false,
  areas: AREAS,
  questions: AREAS.map(({ id }, index) => ({ id: `q${index + 1}`, areaId: id, from: "ctrl", text: `Made-up question ${index + 1}`,
    positive: [{ id: `a${index + 1}-p1`, text: "Made-up strong sign" }, { id: `a${index + 1}-p2`, text: "Another made-up strong sign" }],
    negative: [{ id: `a${index + 1}-n1`, text: "Made-up weak sign" }],
  })),
};
const EMPTY = { answers: {}, scores: {}, result: null as string | null, resultReason: "" };
const at = "2026-12-01T10:00:00Z";

/** What the backend keeps, and does with each change. */
class Backend {
  down = false;
  signedOut = false;
  /** Saves the next form, but the answer never arrives. */
  loseNextAnswer = false;
  record: Record<string, any> = {
    id: "i1", version: 1, formVersion: 0, status: "booked", method: "teams", startsAt: "2026-12-01T09:00:00Z", endsAt: "2026-12-01T09:45:00Z",
    candidateName: "Cara Candidate", campaign: { id: "c1", title: "Night call handlers" }, role: "Call handler", location: "Leeds",
    details: { adjustment: "Extra time to answer" }, questions: QUESTIONS,
    people: [{ id: "ana", name: "Ana Assessor", status: "conducting" }, { id: "ben", name: "Ben Assessor", status: "conducting" }],
    startedAt: at, alone: { askedAt: null, allowed: null },
    hostId: null, typistId: null, form: EMPTY, submission: null, views: {}, corrections: [], decidedAt: null,
  };
  sent: string[] = [];

  save(change: Record<string, unknown>) {
    this.record = { ...this.record, ...change, version: this.record.version + 1 };
  }

  change(who: string, { method, path, body }: Call): Answer | "lost" {
    const step = `${method} ${path.replace("/assessor/interviews/i1/", "")}`;
    const { record } = this;
    if (step !== "PUT form") this.sent.push(`${step}${body ? ` ${JSON.stringify(body)}` : ""}`);
    if (step === "POST start") {
      const people = record.people.map((one: any) => (body.absent.includes(one.id) ? { ...one, status: "absent" } : one));
      const alone = body.aloneReason ? { askedAt: null, allowed: { at, by: "Ana Assessor", reason: body.aloneReason } } : record.alone;
      this.save({ startedAt: at, people, alone });
    } else if (step === "POST alone") this.save({ alone: { ...record.alone, askedAt: at } });
    else if (step === "POST not-held") this.save({ status: "to_book", startsAt: null, endsAt: null, people: record.people.map((one: any) => ({ ...one, status: "released" })) });
    else if (step === "POST typist") this.save({ typistId: who });
    else if (step === "POST host") this.save({ hostId: who });
    else if (step === "PUT method") this.save({ method: body.method });
    else if (step === "PUT no-show") this.save({ status: body.noShow ? "no_show" : "booked" });
    else if (step === "PUT form") {
      if (record.typistId !== who || !["booked", "correcting"].includes(record.status)) return { status: 409, body: { error: "Someone else is typing now." } };
      if (record.formVersion !== body.formVersion) return { status: 409, body: { error: "The form was changed in another window." } };
      this.save({ form: body.form, formVersion: record.formVersion + 1 });
      if (this.loseNextAnswer) {
        this.loseNextAnswer = false;
        return "lost";
      }
    } else if (step === "POST submissions") {
      if (record.formVersion !== body.formVersion) return { status: 409, body: { error: "The form was changed in another window." } };
      const agreed = record.form.result !== "not_agreed";
      this.save({ status: "submitted", submission: { id: `s${record.version}`, by: who, at }, views: agreed ? { [who]: { agrees: true, result: record.form.result, reason: "", at } } : {} });
    } else if (step === "POST views") this.save({ views: { ...record.views, [who]: { ...body, at } } });
    else if (step === "POST correction") {
      const { form, submission, views } = record;
      this.save({ status: "correcting", typistId: who, submission: null, views: {}, corrections: [...record.corrections, { by: who, at, reason: body.reason, original: { form, submission, views } }] });
    } else if (step === "DELETE correction") {
      const { original } = record.corrections.at(-1);
      this.save({ status: "submitted", ...original, corrections: record.corrections.slice(0, -1) });
    } else return { status: 404, body: { error: step } };
    return { body: { data: { version: this.record.version, formVersion: this.record.formVersion } } };
  }
}

const REPORT = {
  results: [{ id: "r1", campaignAssessmentId: "ca1", assessment: "typing", title: "Typing", score: "82%", numericScore: 82, assessmentStatus: "completed", passed: true, weight: 100, metrics: { configuredThreshold: 70 } }],
  compositeScore: 82, assessmentStack: ["typing"], resolvedStackSummary: null,
};

async function openAs(context: BrowserContext, baseURL: string, backend: Backend, who: string) {
  await signIn(context, baseURL, {
    role: "assessor",
    read: (path, query) => {
      if (path.endsWith("/report")) return REPORT;
      if (path !== "/assessor/interviews/i1") return [];
      if (!backend.record.people.some((person: any) => person.id === who && person.status === "conducting")) return new Error("Not found");
      return Number(query.get("after")) === backend.record.version ? null : { ...backend.record, me: who };
    },
  });
  // Sits in front of the usual answers, for changes and for when it all fails.
  await context.route("**/api/assessor/interviews/i1**", async (route) => {
    const request = route.request();
    if (backend.down) return route.abort();
    if (backend.signedOut) return route.fulfill({ status: 401, json: { error: "Unauthorized" } });
    if (request.method() === "GET") return route.fallback();
    const answer = backend.change(who, { method: request.method(), path: new URL(request.url()).pathname.replace("/api", ""), body: request.postData() ? request.postDataJSON() : null });
    if (answer === "lost") return route.abort();
    return route.fulfill({ status: answer.status ?? 200, json: answer.body });
  });
  const page = await context.newPage();
  await page.goto("/assessor-dashboard/interviews/i1");
  await expect(page.getByRole("banner").getByRole("heading", { name: "Cara Candidate" })).toBeVisible();
  return page;
}

async function twoScreens(browser: Browser, baseURL: string) {
  const backend = new Backend();
  const [ana, ben] = await Promise.all(["ana", "ben"].map(async (who) => openAs(await browser.newContext({ baseURL }), baseURL, backend, who)));
  return { backend, ana, ben };
}
const openQuestion = (page: Page, number: number) =>
  page.getByRole("navigation", { name: "Interview steps" }).getByRole("button", { name: `Q${number}`, exact: false }).click();
const openReview = (page: Page) =>
  page.getByRole("navigation", { name: "Interview steps" }).getByRole("button", { name: /^Review/ }).click();
/** Leaves out the hidden one Next.js keeps for page titles. */
const alerts = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');
const notes = (page: Page) => page.getByLabel("Notes");

async function fillIn(page: Page) {
  for (let number = 1; number <= AREAS.length; number += 1) {
    await openQuestion(page, number);
    await page.getByRole("group", { name: "Positive indicators" }).getByRole("checkbox").first().check();
    await page.getByRole("radio", { name: "4", exact: true }).check();
    await page.getByLabel("Reason for the score").fill(`Reason ${number}`);
  }
}
async function submit(page: Page, result: string) {
  await openReview(page);
  await page.getByRole("radio", { name: result }).check();
  await page.getByLabel("Reason", { exact: true }).fill("Clear examples");
  await confirm(page, result === "We don't agree" ? "Are you sure you want to confirm that you don't agree?" : `Are you sure you want to confirm the result as ${result}?`);
}
async function confirm(page: Page, question: string) {
  await page.getByRole("button", { name: "Submit the result" }).click();
  const dialog = page.getByRole("alertdialog", { name: question });
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(dialog).toHaveCount(0);
}

/** Taking over stops whoever is typing, so it asks first. */
async function takeOver(page: Page, from: string) {
  await page.getByRole("button", { name: "Take over typing" }).click();
  const dialog = page.getByRole("alertdialog", { name: `Take over typing from ${from}?` });
  await dialog.getByRole("button", { name: "Take over" }).click();
  await expect(dialog).toHaveCount(0);
}

test("two assessors complete one interview without losing anything", async ({ browser, baseURL }) => {
  test.slow();
  const { backend, ana, ben } = await twoScreens(browser, baseURL!);
  const errors: string[] = [];
  for (const screen of [ana, ben]) screen.on("pageerror", (error) => errors.push(error.message));

  // Nobody can type until they say so.
  await expect(notes(ana)).not.toBeEditable();
  await ana.getByRole("button", { name: "Start typing" }).click();
  await notes(ana).fill("Ana's notes");
  await expect(notes(ben)).toHaveValue("Ana's notes");
  await expect(notes(ben)).not.toBeEditable();
  await expect(ben.getByText("Ana Assessor is typing. You're seeing it live.")).toBeVisible();

  // Swapping who types keeps what was written, and stops the first person.
  await ben.getByRole("button", { name: "Take over typing" }).click();
  await ben.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(notes(ana)).toBeEditable();
  expect(backend.sent).toEqual(["POST typist"]);
  await takeOver(ben, "Ana Assessor");
  await notes(ben).fill("Ana's notes, then Ben's");
  await expect(notes(ana)).toHaveValue("Ana's notes, then Ben's");
  await expect(notes(ana)).not.toBeEditable();

  // It can't be submitted half done, and a refresh loses nothing.
  await openReview(ben);
  await expect(ben.getByRole("button", { name: "Submit the result" })).toBeDisabled();
  await fillIn(ben);
  await expect(ben.getByText(/^Saved \d/)).toBeVisible();
  await ben.reload();
  await expect(ben.getByLabel("Reason for the score")).toHaveValue("Reason 5");
  await submit(ben, "PASS");

  // The other assessor confirms on their own screen.
  await expect(ben.getByText("Waiting for Ana Assessor.")).toBeVisible();
  await expect(ben.getByRole("button", { name: "Confirm the result" })).toHaveCount(0);
  await ana.getByRole("button", { name: "Confirm the result" }).click();
  const agree = ana.getByRole("alertdialog", { name: "Confirm the result as PASS?" });
  await agree.getByRole("button", { name: "Cancel" }).click();
  expect(backend.sent.filter((step) => step.startsWith("POST views"))).toEqual([]);
  await ana.getByRole("button", { name: "Confirm the result" }).click();
  await agree.getByRole("button", { name: "Confirm" }).click();
  await expect(ben.getByText("Everyone has confirmed.")).toBeVisible();
  await openQuestion(ben, 1);
  await expect(notes(ben)).toHaveValue("Ana's notes, then Ben's");
  await expect(notes(ben)).not.toBeEditable();

  // A correction needs a reason, keeps the original and is confirmed again.
  await ana.getByRole("button", { name: "Correct this record" }).click();
  await expect(ana.getByRole("button", { name: "Start correcting" })).toBeDisabled();
  await ana.getByLabel("Why does it need correcting?").fill("Wrong score for question 1");
  await ana.getByRole("button", { name: "Start correcting" }).click();
  await openQuestion(ana, 1);
  await ana.getByRole("radio", { name: "2", exact: true }).check();
  await openReview(ana);
  await confirm(ana, "Are you sure you want to confirm the result as PASS?");
  await openReview(ben);
  await expect(ben.getByRole("button", { name: "Confirm the result" })).toBeVisible();
  await ana.getByText("See the original").click();
  await expect(ana.getByRole("listitem").filter({ hasText: "Wrong score for question 1" }).getByText("Score 4")).toHaveCount(AREAS.length);
  expect(errors).toEqual([]);
});

test.describe("starting", () => {
  const minutes = (count: number) => new Date(Date.now() + count * 60_000).toISOString();
  /** Booked for a few minutes ago, and nobody has said who's there. */
  async function waiting(browser: Browser, baseURL: string, change: Record<string, unknown> = {}) {
    const backend = new Backend();
    backend.save({ startedAt: null, startsAt: minutes(-5), endsAt: minutes(40), ...change });
    const open = async (who: string) => openAs(await browser.newContext({ baseURL }), baseURL, backend, who);
    const ana = await open("ana");
    return { backend, open, ana, panel: ana.getByRole("region", { name: "Before you start" }) };
  }

  test("asks who's here, then opens the form for everyone", async ({ browser, baseURL }) => {
    const { backend, open, ana, panel } = await waiting(browser, baseURL!);
    const ben = await open("ben");
    // The questions can be read, but nobody can type.
    await expect(ana.getByText("Made-up question 1")).toBeVisible();
    await expect(ana.getByRole("button", { name: "Start typing" })).toHaveCount(0);
    await expect(panel).toContainText("Ana Assessor (you)");
    // No answer is picked, so there's no next step to press by mistake.
    await expect(panel.getByRole("radio")).toHaveCount(2);
    await expect(panel.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Start the interview" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Ask the hiring manager" })).toHaveCount(0);
    await panel.getByRole("radio", { name: "Ben Assessor is here" }).check();
    await panel.getByRole("button", { name: "Start the interview" }).click();
    await expect(panel).toHaveCount(0);
    await ben.getByRole("button", { name: "Start typing" }).click();
    await expect(notes(ben)).toBeEditable();
    expect(backend.sent).toEqual(['POST start {"absent":[],"aloneReason":null}', "POST typist"]);
  });

  test("one assessor waits for the hiring manager to allow it", async ({ browser, baseURL }) => {
    const { backend, ana, panel } = await waiting(browser, baseURL!);
    await panel.getByRole("radio", { name: "Ben Assessor is not here" }).check();
    await panel.getByRole("button", { name: "Ask the hiring manager" }).click();
    await expect(panel).toContainText("You've asked the hiring manager if you can go ahead alone.");
    backend.save({ alone: { askedAt: at, allowed: { at, by: "Harry Manager", reason: "Ben is ill" } } });
    await expect(panel).toContainText("Harry Manager has allowed this to go ahead with one assessor.");
    await panel.getByRole("button", { name: "Start with one assessor" }).click();
    await expect(ana.getByRole("list", { name: "Assessors conducting this interview" }).getByRole("listitem")).toHaveText(["Ana Assessor (you)", "Ben Assessor · not here"]);
    expect(backend.sent).toEqual(["POST alone", 'POST start {"absent":["ben"],"aloneReason":null}']);
  });

  test("everyone who isn't here is named, and the others can start", async ({ browser, baseURL }) => {
    const people = ["Ana", "Ben", "Cat", "Dan"].map((name) => ({ id: name.toLowerCase(), name: `${name} Assessor`, status: "conducting" }));
    const { backend, panel } = await waiting(browser, baseURL!, { people });
    await panel.getByRole("radio", { name: "Ben Assessor is here" }).check();
    await panel.getByRole("radio", { name: "Cat Assessor is not here" }).check();
    await expect(panel.getByRole("button", { name: "Start the interview" })).toHaveCount(0);
    await panel.getByRole("radio", { name: "Dan Assessor is not here" }).check();
    await expect(panel).toContainText("Cat Assessor and Dan Assessor are marked as not here. They can still join later.");
    await panel.getByRole("button", { name: "Start the interview" }).click();
    await expect(panel).toHaveCount(0);
    expect(backend.sent).toEqual(['POST start {"absent":["cat","dan"],"aloneReason":null}']);
  });

  test("a hiring manager on their own says why", async ({ browser, baseURL }) => {
    const { backend, panel } = await waiting(browser, baseURL!, { people: [{ id: "ana", name: "Ana Assessor", status: "conducting", isManager: true }] });
    await expect(panel).toContainText("Nobody else is conducting this.");
    await expect(panel.getByRole("button", { name: "Start with one assessor" })).toBeDisabled();
    await panel.getByLabel("Why are you going ahead alone?").fill("Ben is ill");
    await panel.getByRole("button", { name: "Start with one assessor" }).click();
    await expect(panel).toHaveCount(0);
    expect(backend.sent).toEqual(['POST start {"absent":[],"aloneReason":"Ben is ill"}']);
  });

  test("it can be called off if it couldn't go ahead", async ({ browser, baseURL }) => {
    const { backend, ana, panel } = await waiting(browser, baseURL!);
    await panel.getByRole("button", { name: "It couldn't go ahead" }).click();
    await expect(panel).toContainText("Cara Candidate gets an apology and can choose another time.");
    await panel.getByRole("button", { name: "Yes, it couldn't go ahead" }).click();
    await expect(ana.getByRole("heading", { name: "You're not conducting this interview any more." })).toBeVisible();
    expect(backend.sent).toEqual(["POST not-held"]);
  });

  test("it can only be read until an hour before", async ({ browser, baseURL }) => {
    const { ana, panel } = await waiting(browser, baseURL!, { startsAt: minutes(300), endsAt: minutes(345) });
    await expect(ana.getByText(/^You can read the questions now\. You can start from \d\d:\d\d on /)).toBeVisible();
    await expect(panel).toHaveCount(0);
    await expect(ana.getByRole("button", { name: "Start typing" })).toHaveCount(0);
    await expect(ana.getByText("Made-up question 1")).toBeVisible();
  });
});

test("a result that doesn't match its scores asks why", async ({ browser, baseURL }) => {
  const { ana } = await twoScreens(browser, baseURL!);
  await ana.getByRole("button", { name: "Start typing" }).click();
  await fillIn(ana);
  await openReview(ana);
  await ana.getByRole("radio", { name: "FAIL" }).check();
  await expect(ana.getByText("This is a FAIL, but every area scored 3 or more.")).toBeVisible();
  await openQuestion(ana, 1);
  await ana.getByRole("radio", { name: "2", exact: true }).check();
  await openReview(ana);
  await expect(ana.getByText("but every area scored")).toHaveCount(0);
  await ana.getByRole("radio", { name: "PASS" }).check();
  await expect(ana.getByText(/^This is a PASS, but .+ scored under 3\./)).toBeVisible();
  await ana.getByLabel("Why is it still a PASS?").fill("Strong everywhere else");

  // Cancelling sends nothing.
  await ana.getByRole("button", { name: "Submit the result" }).click();
  await expect(ana.getByRole("alertdialog")).toContainText("scored under 3. The hiring manager will see your reason.");
  await ana.getByRole("button", { name: "Cancel" }).click();
  await expect(ana.getByRole("button", { name: "Submit the result" })).toBeEnabled();
  await confirm(ana, "Are you sure you want to confirm the result as PASS?");
  await expect(ana.getByRole("heading", { name: "PASS", exact: true })).toBeVisible();
});

test("a correction can be cancelled, which brings back the original", async ({ browser, baseURL }) => {
  const { ana } = await twoScreens(browser, baseURL!);
  await ana.getByRole("button", { name: "Start typing" }).click();
  await fillIn(ana);
  await submit(ana, "PASS");
  await ana.getByRole("button", { name: "Correct this record" }).click();
  await ana.getByLabel("Why does it need correcting?").fill("Second thoughts");
  await ana.getByRole("button", { name: "Start correcting" }).click();
  await ana.getByLabel("Reason", { exact: true }).fill("Something else");
  await ana.getByRole("button", { name: "Cancel the correction" }).click();
  await expect(ana.getByRole("heading", { name: "PASS", exact: true })).toBeVisible();
  await expect(ana.getByText("Clear examples")).toBeVisible();
});

test("when they don't agree, each view is recorded", async ({ browser, baseURL }) => {
  const { ana, ben } = await twoScreens(browser, baseURL!);
  await ana.getByRole("button", { name: "Start typing" }).click();
  await fillIn(ana);
  await submit(ana, "We don't agree");
  for (const [screen, choice] of [[ana, "PASS"], [ben, "FAIL"]] as const) {
    await screen.getByRole("radio", { name: choice }).check();
    await screen.getByLabel("Your reason").fill(`Because: ${choice}`);
    await screen.getByRole("button", { name: "Save your view" }).click();
  }
  await expect(ana.getByText("Because: FAIL")).toBeVisible();
  await expect(ben.getByText("Because: PASS")).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Not agreed" })).toBeVisible();
});

test.describe("when saving goes wrong", () => {
  test("typing carries on offline or signed out, and is saved afterwards", async ({ browser, baseURL }) => {
    const { backend, ana, ben } = await twoScreens(browser, baseURL!);
    await ana.getByRole("button", { name: "Start typing" }).click();
    await expect(notes(ana)).toBeEditable();
    backend.down = true;
    await notes(ana).fill("Typed with no connection");
    await expect(ana.getByText("Not saved. Keep this page open.")).toBeVisible();
    backend.down = false;
    await expect(notes(ben)).toHaveValue("Typed with no connection");

    backend.signedOut = true;
    await notes(ana).fill("Typed after being signed out");
    await expect(alerts(ana)).toContainText("You've been signed out.");
    await expect(notes(ana)).toBeEditable();
    backend.signedOut = false;
    await expect(notes(ben)).toHaveValue("Typed after being signed out");
    await expect(ana.getByText("You've been signed out.")).toHaveCount(0);
  });

  test("a save whose answer is lost isn't mistaken for someone else's", async ({ browser, baseURL }) => {
    const { backend, ana, ben } = await twoScreens(browser, baseURL!);
    await ana.getByRole("button", { name: "Start typing" }).click();
    await expect(notes(ana)).toBeEditable();
    backend.loseNextAnswer = true;
    await notes(ana).fill("First");
    await expect.poll(() => backend.record.formVersion).toBe(1);
    await notes(ana).fill("First, and more");
    await expect(notes(ben)).toHaveValue("First, and more");
    await expect(alerts(ana)).toHaveCount(0);
  });

  test("what couldn't be saved is shown when someone else has taken over", async ({ browser, baseURL }) => {
    const { backend, ana, ben } = await twoScreens(browser, baseURL!);
    await ana.getByRole("button", { name: "Start typing" }).click();
    await notes(ana).fill("Saved");
    await expect(notes(ben)).toHaveValue("Saved");
    // Ana loses her connection. Ben carries on without her.
    let cut = true;
    await ana.context().route("**/api/assessor/interviews/i1**", (route) => (cut ? route.abort() : route.fallback()));
    await notes(ana).fill("Written on the train");
    await takeOver(ben, "Ana Assessor");
    await notes(ben).fill("Ben carried on");
    await expect.poll(() => JSON.stringify(backend.record.form)).toContain("Ben carried on");
    cut = false;
    await expect(alerts(ana)).toContainText("Someone else started typing before your last changes were saved.");
    await expect(alerts(ana)).toContainText("Written on the train");
    await expect(notes(ana)).toHaveValue("Ben carried on");
    await alerts(ana).getByRole("button", { name: "Close" }).click();
    await expect(alerts(ana)).toHaveCount(0);
  });
});

test("the last change is saved when the page is closed", async ({ browser, baseURL }) => {
  const { backend, ana } = await twoScreens(browser, baseURL!);
  await ana.getByRole("button", { name: "Start typing" }).click();
  await notes(ana).fill("Last words");
  await ana.getByRole("link", { name: "Interviews" }).click();
  await expect(ana).toHaveURL(/assessor-dashboard$/, { timeout: 25_000 });
  await expect.poll(() => JSON.stringify(backend.record.form)).toContain("Last words");
});

test("the candidate's side shows what they need, their report, and no-shows", async ({ browser, baseURL }) => {
  const { backend, ana, ben } = await twoScreens(browser, baseURL!);
  const candidate = ana.getByRole("region", { name: "Candidate", exact: true });
  await expect(candidate.getByText("Extra time to answer")).toBeVisible();
  // The same report hiring managers read, without their notes or decision.
  const report = candidate.getByRole("region", { name: "Assessment report" });
  await expect(report).toContainText("82overall, out of 100");
  await expect(report.getByText(/decision/i)).toHaveCount(0);
  const answers = ana.waitForRequest((request) => request.url().includes("/evidence"));
  await report.getByRole("button", { name: /Typing/ }).click();
  const popUp = ana.getByRole("dialog", { name: "Typing" });
  await popUp.getByRole("button", { name: "Candidate's answers" }).click();
  // Their own address: a hiring manager's would be refused.
  expect(new URL((await answers).url()).pathname).toBe("/api/assessor/interviews/i1/report/assessments/ca1/evidence");
  await popUp.getByRole("button", { name: "Close" }).click();
  await expect(popUp).toHaveCount(0);
  await candidate.getByLabel("Interview by").click();
  await ana.getByRole("option", { name: "Phone" }).click();
  await expect(ben.getByLabel("Interview by")).toHaveText("Phone");
  await candidate.getByRole("button", { name: "They didn't turn up" }).click();
  await candidate.getByRole("button", { name: "Yes, mark it" }).click();
  await expect(ben.getByText("Marked as not turning up.")).toBeVisible();
  await expect(ben.getByRole("button", { name: "Start typing" })).toHaveCount(0);
  await ben.getByRole("button", { name: "They did turn up" }).click();
  await expect(ana.getByRole("button", { name: "Start typing" })).toBeVisible();

  // Taken off it, Ben can't see it any more.
  backend.record = { ...backend.record, version: 99, people: [backend.record.people[0], { ...backend.record.people[1], status: "left" }] };
  await expect(ben.getByRole("heading", { name: "You're not conducting this interview any more." })).toBeVisible();
});

test("a decided interview can't be changed", async ({ browser, baseURL }) => {
  const backend = new Backend();
  const form = { ...EMPTY, result: "pass", resultReason: "Strong" };
  backend.record = { ...backend.record, status: "submitted", form, submission: { id: "s1", by: "ana", at }, views: { ana: { agrees: true, result: "pass", reason: "", at } }, decidedAt: at };
  const page = await openAs(await browser.newContext({ baseURL }), baseURL!, backend, "ben");
  await expect(page.getByText("The hiring manager has decided")).toBeVisible();
  await expect(page.getByRole("button", { name: "Correct this record" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Confirm the result" })).toHaveCount(0);
});

test("on a phone, the form and the candidate take turns", async ({ browser, baseURL }) => {
  const page = await openAs(await browser.newContext({ baseURL, viewport: { width: 375, height: 740 } }), baseURL!, new Backend(), "ana");
  await expect(page.getByText("Q1. Made-up question 1")).toBeVisible();
  await expect(page.getByText("Extra time to answer")).toBeHidden();
  await page.getByRole("button", { name: "Candidate", exact: true }).click();
  await expect(page.getByText("Extra time to answer")).toBeVisible();
  await expect(page.getByText("Q1. Made-up question 1")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("a question with nothing to tick needs notes", async ({ browser, baseURL }) => {
  const backend = new Backend();
  const [first] = QUESTIONS.questions;
  backend.record.questions = { ...QUESTIONS, areas: [AREAS[3]], questions: [{ ...first, areaId: "a4", positive: [], negative: [] }] };
  const ana = await openAs(await browser.newContext({ baseURL }), baseURL!, backend, "ana");
  await ana.getByRole("button", { name: "Start typing" }).click();
  await expect(ana.getByLabel("No evidence seen")).toHaveCount(0);
  await expect(ana.getByRole("group", { name: "Positive indicators" })).toHaveCount(0);
  await openReview(ana);
  await expect(ana.getByText("Question 1: add notes about their answer")).toBeVisible();
  await openQuestion(ana, 1);
  await notes(ana).fill("They gave a clear example");
  await openReview(ana);
  await expect(ana.getByText("Question 1: add notes about their answer")).toHaveCount(0);
});

test("zoomed right in, the whole form can still be reached and nothing runs off the side", async ({ browser, baseURL }) => {
  // What a 1280 by 1024 window holds at 400%.
  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 256 } });
  const page = await openAs(context, baseURL!, new Backend(), "ana");
  await page.getByRole("button", { name: "Start typing" }).click();
  await notes(page).fill("Typed at 400%");
  await expect(notes(page)).toBeInViewport({ ratio: 0.9 });
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByRole("heading", { name: /^Q2\./ })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
