import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signIn, type Answer, type Call } from "./support";

/**
 * The hiring manager's side of interviews: sending someone, following it, and
 * deciding afterwards. These are the real pages, signed in with a made-up
 * session. The API is made up here, so nothing is saved or sent.
 */
const HOUR = 3_600_000;
const from = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const at = "2026-12-01T10:00:00Z";
const EMPTY = { answers: {}, scores: {}, result: null, resultReason: "" };
const FORM = {
  answers: { q1: { ticks: ["calm-1"], noEvidence: false, notes: "They described a busy night shift." } },
  scores: { calm: { score: 4, reason: "A clear example" } },
  result: "pass",
  resultReason: "Strong overall",
};
const QUESTIONS = {
  number: 1, maxScore: 5,
  areas: [{ id: "calm", kind: "competency", title: "Stays calm", positive: [{ id: "calm-1", text: "Made-up positive" }], negative: [{ id: "calm-2", text: "Made-up negative" }] }],
  questions: [{ id: "q1", areaId: "calm", text: "Made-up question one" }],
};
const ANA = { id: "ana", name: "Ana Assessor", status: "conducting" };
const BEN = { id: "ben", name: "Ben Assessor", status: "asked" };

const interview = (more: Record<string, unknown> = {}) => ({
  id: "i1", version: 1, formVersion: 0, status: "to_book", method: "teams", startsAt: null, endsAt: null,
  candidateName: "Cara Candidate", campaign: { id: "k1", title: "Nights" }, role: "Call handler", location: "Leeds",
  details: {}, questions: QUESTIONS, people: [], hostId: null, typistId: null, form: EMPTY, submission: null, views: {},
  corrections: [], decidedAt: null, changeRequest: null, startedAt: null, alone: { askedAt: null, allowed: null }, ...more,
});
const booked = (more: Record<string, unknown> = {}) =>
  interview({ status: "booked", startsAt: from(72), endsAt: from(72.75), people: [ANA, BEN], ...more });
const submitted = (more: Record<string, unknown> = {}) =>
  booked({
    status: "submitted", startsAt: from(-48), endsAt: from(-47), form: FORM, submission: { id: "s1", by: "ana", at },
    people: [ANA, { ...BEN, status: "conducting" }],
    views: { ana: { agrees: true, result: "pass", reason: "", at } }, ...more,
  });

type Interview = ReturnType<typeof interview>;
type Setup = { interviews: Interview[] | null; freeTimes?: number; hmDecision?: string; change?: (call: Call) => Answer | undefined };

/** The page about one candidate, with a backend that a test can change. */
async function openCandidate(context: BrowserContext, page: Page, baseURL: string, setup: Setup) {
  const now = { freeTimes: 3, hmDecision: "pending", hmDecisionNote: null as string | null, ...setup };
  const changes = await signIn(context, baseURL, {
    role: "hiring_manager",
    read: (path) => {
      if (path.endsWith("/interview-settings")) return { minutes: 45, gapMinutes: 15, freeTimes: now.freeTimes };
      if (path.endsWith("/team")) {
        const person = (id: string, name: string | null, status = "active") => ({ id: `ca-${id}`, membershipId: status === "active" ? id : null, name, email: `${id}@example.test`, status });
        return { access: "owner", owner: null, helpers: [], available: [], interviews: { available: [], assessors: [person("ana", "Ana Assessor"), person("ben", "Ben Assessor"), person("cat", "Cat Assessor"), person("ina", null, "invited")] } };
      }
      if (!path.endsWith("/report")) return undefined;
      return {
        sessionId: "a1", candidate: { documentId: "u2", name: "Cara Candidate", email: "cara@example.test" },
        campaign: { documentId: "k1", name: "Nights", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["typing"] },
        assessmentSession: null, compositeScore: 82.4, hmDecision: now.hmDecision, hmDecisionNote: now.hmDecisionNote, hasRecruitment: true, hiring: null,
        results: [{ id: "r1", assessment: "typing", title: "Typing", score: "82%", numericScore: 82, assessmentStatus: "completed", passed: true }],
        interviews: now.interviews,
      };
    },
    change: (call) => {
      const answer = setup.change?.(call);
      if (answer) return answer;
      if (call.path.endsWith("/decision")) {
        now.hmDecision = { approve: "approved", reject: "rejected" }[call.body.decision as string] ?? "pending";
        now.hmDecisionNote = call.body.note ?? null;
        return { body: { data: { hmDecision: now.hmDecision } } };
      }
      return undefined;
    },
  });
  await page.goto("/hiring-manager-dashboard/candidates/a1");
  const decision = page.getByRole("region", { name: "Hiring decision" });
  await expect(decision).toBeVisible();
  return { now, changes, decision, section: page.getByRole("region", { name: "Interview", exact: true }) };
}
const PATH = "/hiring-manager/candidate-sessions/a1";
const button = (name: string) => ["button", { name, exact: true }] as const;

test("someone is sent to interview, with what they need on the day", async ({ context, page, baseURL }) => {
  const { now, changes, decision, section } = await openCandidate(context, page, baseURL!, {
    interviews: [],
    change: ({ method, path, body }) => {
      if (method === "POST" && path === `${PATH}/interviews`) now.interviews = [interview({ method: body.method, details: { address: body.address, adjustment: body.adjustment } })];
      return undefined;
    },
  });
  await expect(section).toHaveCount(0);
  await expect(decision.getByRole("button")).toHaveText(["Reject", "Pass without an interview", "Send to interview"]);
  await decision.getByRole(...button("Send to interview")).click();
  await expect(decision.getByText("Interviews are 45 minutes. There are 3 free times to choose from.")).toBeVisible();
  await decision.getByRole("radio", { name: "Face to face" }).check();
  await expect(decision.getByRole(...button("Send to interview"))).toBeDisabled();
  await decision.getByLabel("Address").fill("1 Made-up Road, Leeds");
  await decision.getByLabel("Anything they need on the day (optional)").fill("Extra time");
  await decision.getByRole(...button("Send to interview")).click();

  await expect(section).toContainText("Waiting for them to book");
  await expect(section).toContainText("1 Made-up Road, Leeds");
  await expect(section).toContainText("Extra time");
  expect(changes).toEqual([{ method: "POST", path: `${PATH}/interviews`, body: { method: "face_to_face", address: "1 Made-up Road, Leeds", adjustment: "Extra time" } }]);
  // They can still decide, and are told what it does.
  await expect(decision).toContainText("Deciding now calls off the interview.");
  await expect(decision.getByRole("button")).toHaveText(["Reject", "Pass without an interview"]);
});

test("they're warned when there's nothing to book, and told why sending failed", async ({ context, page, baseURL }) => {
  const { decision } = await openCandidate(context, page, baseURL!, {
    interviews: [], freeTimes: 0,
    change: () => ({ status: 409, body: { error: "This campaign has ended." } }),
  });
  await decision.getByRole(...button("Send to interview")).click();
  await expect(decision.getByRole("status").getByRole("link", { name: "Add some to the campaign" })).toHaveAttribute("href", "/hiring-manager-dashboard/campaigns/k1#interview-times");
  await decision.getByLabel("Anything they need on the day (optional)").fill("A quiet room");
  await decision.getByRole(...button("Send to interview")).click();
  await expect(decision.getByRole("alert")).toHaveText("This campaign has ended.");
  await expect(decision.getByLabel("Anything they need on the day (optional)")).toHaveValue("A quiet room");
});

test("passing someone on without an interview needs a reason", async ({ context, page, baseURL }) => {
  const { changes, decision } = await openCandidate(context, page, baseURL!, { interviews: [] });
  await decision.getByRole(...button("Pass without an interview")).click();
  const pass = decision.getByRole(...button("Pass on to recruitment"));
  await expect(pass).toBeDisabled();
  await decision.getByLabel("Why are you passing them on without an interview?").fill("They did this job last year");
  await pass.click();
  await expect(decision).toContainText("Passed on without an interview: They did this job last year");
  expect(changes).toEqual([{ method: "POST", path: `${PATH}/decision`, body: { decision: "approve", note: "They did this job last year" } }]);
});

test("someone who can't make the times can book again", async ({ context, page, baseURL }) => {
  const { now, changes, section } = await openCandidate(context, page, baseURL!, {
    interviews: [booked({ changeRequest: { at, note: "I start work at 9" } })],
    change: ({ path }) => {
      if (path.endsWith("/rebooking")) now.interviews = [interview()];
      return undefined;
    },
  });
  await expect(page.getByText("Needs another time. Go to the interview")).toBeVisible();
  await expect(section).toContainText("Cara Candidate can't make this time.");
  await expect(section).toContainText("I start work at 9");
  await section.getByRole(...button("Let them book again")).click();
  await expect(section).toContainText("Cara Candidate has been asked to choose a time.");
  // With the time on the page, in case they've booked another since.
  expect(changes).toEqual([{ method: "POST", path: `${PATH}/interviews/i1/rebooking`, body: { startsAt: expect.stringMatching(/Z$/) } }]);
});

test("a booked interview shows who is on it, and can be changed or called off", async ({ context, page, baseURL }) => {
  let busy = true;
  const { now, changes, decision, section } = await openCandidate(context, page, baseURL!, {
    interviews: [booked({ details: { adjustment: "Extra time" }, people: [{ ...ANA, isManager: true }, BEN, { id: "dee", name: "Dee Released", status: "released" }] })],
    change: ({ method, path, body }) => {
      if (method === "DELETE") now.interviews = [booked({ status: "cancelled" })];
      if (!path.endsWith("/assessors/cat")) return undefined;
      if (busy) return { status: 409, body: { error: "They're already on another interview then." } };
      now.interviews = [booked({ people: [ANA, BEN, { id: "cat", name: "Cat Assessor", status: body.on ? "conducting" : "left" }] })];
      return undefined;
    },
  });
  const people = section.getByRole("list", { name: "Assessors on this interview" }).getByRole("listitem");
  await expect(people).toHaveText(["Ana Assessor · also a hiring manager on this campaignConducting", "Ben AssessorHasn't answered yet"]);
  await expect(section).toContainText("Not added yet. One of the assessors adds it.");
  await expect(decision).toContainText(/Deciding now calls off the interview on .+\. Cara Candidate is told it isn't going ahead\./);

  await section.getByRole(...button("Change assessors")).click();
  await expect(section.getByRole("list", { name: "The campaign's assessors" }).getByRole("button")).toHaveText(["Take off", "Take off", "Add"]);
  await section.getByRole(...button("Add Cat Assessor")).click();
  await expect(section.getByRole("alert")).toHaveText("They're already on another interview then.");
  busy = false;
  await section.getByRole(...button("Add Cat Assessor")).click();
  await expect(people).toHaveCount(3);
  await expect(section.getByRole(...button("Take Cat Assessor off"))).toBeVisible();

  await section.getByRole(...button("Call it off")).click();
  await expect(section).toContainText("Cara Candidate and the assessors are told it isn't going ahead.");
  await section.getByRole(...button("Leave it as it is")).click();
  await section.getByRole(...button("Call it off")).click();
  await section.getByRole(...button("Call it off")).click();
  await expect(section).toContainText("Their interview was called off.");
  await expect(decision.getByRole(...button("Send to interview"))).toBeVisible();
  expect(changes.map(({ method, path }) => `${method} ${path.replace(PATH, "")}`)).toEqual([
    "PUT /interviews/i1/assessors/cat", "PUT /interviews/i1/assessors/cat", "DELETE /interviews/i1",
  ]);
});

test("one assessor can be allowed to go ahead, with a reason", async ({ context, page, baseURL }) => {
  const asking = (alone: unknown, more: Record<string, unknown> = {}) => booked({ startsAt: from(-0.1), endsAt: from(0.65), people: [ANA, { ...BEN, status: "conducting" }], alone, ...more });
  const { now, changes, section } = await openCandidate(context, page, baseURL!, {
    interviews: [asking({ askedAt: at, allowed: null })],
    change: ({ path, body }) => {
      if (path.endsWith("/one-assessor")) now.interviews = [asking({ askedAt: at, allowed: { at, by: "Harry Manager", reason: body.note } })];
      return undefined;
    },
  });
  await expect(section).toContainText("Only one assessor is there, and they're asking to go ahead without a second.");
  await section.getByRole(...button("Allow one assessor")).click();
  await expect(section.getByRole(...button("Allow it"))).toBeDisabled();
  await section.getByLabel("Why can this go ahead with one assessor?").fill("Ben is ill");
  await section.getByRole(...button("Allow it")).click();
  await expect(section).toContainText("Harry Manager allowed one assessor: Ben is ill");
  await expect(section.getByRole(...button("Allow one assessor"))).toHaveCount(0);
  expect(changes).toEqual([{ method: "POST", path: `${PATH}/interviews/i1/one-assessor`, body: { note: "Ben is ill" } }]);

  // It stays with the result, and shows who wasn't there.
  now.interviews = [submitted({ startedAt: at, people: [ANA, { ...BEN, status: "absent" }], alone: { askedAt: at, allowed: { at, by: "Harry Manager", reason: "Ben is ill" } } })];
  await page.reload();
  await expect(section).toContainText("Harry Manager allowed one assessor: Ben is ill");
  await expect(section).not.toContainText("Ben Assessor hasn't answered yet");
});

test("someone who didn't turn up can be sent again, the same way as before", async ({ context, page, baseURL }) => {
  const { changes, decision, section } = await openCandidate(context, page, baseURL!, {
    interviews: [booked({ status: "no_show", startsAt: from(-48), endsAt: from(-47), method: "phone", details: { phone: "07700 900123", adjustment: "Extra time" } })],
  });
  await expect(section).toContainText("An assessor marked that Cara Candidate didn't turn up.");
  await expect(section.getByRole("button")).toHaveCount(0);
  await decision.getByRole(...button("Ask for another interview")).click();
  await expect(decision.getByRole("radio", { name: "Phone" })).toBeChecked();
  await decision.getByRole(...button("Send to interview")).click();
  await expect.poll(() => changes).toEqual([{ method: "POST", path: `${PATH}/interviews`, body: { method: "phone", adjustment: "Extra time" } }]);
});

test("the interview result is shown beside the assessments, then they decide", async ({ context, page, baseURL }) => {
  const { changes, decision, section } = await openCandidate(context, page, baseURL!, { interviews: [submitted()] });
  await expect(section).toContainText("Strong overall");
  await expect(section).toContainText("Ben Assessor hasn't answered yet. You can decide without them.");
  await expect(section.getByText("They described a busy night shift.")).toBeHidden();
  await section.getByText("What they wrote for each question").click();
  await expect(section.getByText("They described a busy night shift.")).toBeVisible();
  await expect(section.getByText("Made-up positive")).toBeVisible();
  await expect(section.getByText("Made-up negative")).toHaveCount(0);
  await expect(decision.getByRole("definition")).toHaveText(["82.4 / 100", "PASS"]);
  await expect(decision.getByRole("button")).toHaveText(["Reject", "Ask for another interview", "Pass"]);
  await decision.getByRole(...button("Pass")).click();
  await expect(decision).toContainText("Passed on to recruitment.");
  expect(changes).toEqual([{ method: "POST", path: `${PATH}/decision`, body: { decision: "approve" } }]);
});

test("passing someone on after a FAIL needs a reason", async ({ context, page, baseURL }) => {
  const form = { ...FORM, result: "fail", resultReason: "Not ready yet" };
  const { changes, decision, section } = await openCandidate(context, page, baseURL!, { interviews: [submitted({ form })] });
  await expect(section).toContainText("This is a FAIL, but every area scored 3 or more. Their reason is below.");
  await expect(decision.getByRole("definition").last()).toHaveText("FAIL");
  await expect(decision.getByRole("button")).toHaveText(["Reject", "Pass anyway", "Ask for another interview"]);
  await decision.getByRole(...button("Pass anyway")).click();
  await decision.getByLabel("Their interview result was FAIL. Why are you passing them on?").fill("Strong on everything else");
  await decision.getByRole(...button("Pass on to recruitment")).click();
  await expect(decision).toContainText("Passed on after a FAIL: Strong on everything else");
  expect(changes).toEqual([{ method: "POST", path: `${PATH}/decision`, body: { decision: "approve", note: "Strong on everything else" } }]);
});

test("assessors who disagree are shown, and a result being corrected shows the original", async ({ context, page, baseURL }) => {
  const views = { ana: { agrees: true, result: "pass", reason: "", at }, ben: { agrees: false, result: "fail", reason: "I heard no example", at } };
  const { now, decision, section } = await openCandidate(context, page, baseURL!, { interviews: [submitted({ views })] });
  await expect(section).toContainText("The assessors didn't agree");
  await expect(section).toContainText("Ben Assessor: FAILI heard no example");
  await expect(decision.getByRole("definition").last()).toHaveText("The assessors didn't agree");

  now.interviews = [submitted({ status: "correcting", submission: null, views: {}, corrections: [{ by: "ben", at, reason: "Wrong score", original: { form: FORM, submission: { id: "s1", by: "ana", at }, views } }] })];
  await page.reload();
  await expect(section).toContainText("Ben Assessor is correcting this result. This is the original.");
  await expect(decision).toContainText("Ben Assessor is correcting the result. Deciding now keeps the original.");
  await expect(decision.getByRole("button")).toHaveText(["Reject", "Pass"]);
});

test("a second interview keeps the first one's result", async ({ context, page, baseURL }) => {
  const { decision, section } = await openCandidate(context, page, baseURL!, { interviews: [submitted(), interview({ id: "i2" })] });
  await expect(section).toContainText("Waiting for them to book");
  await section.getByText("Earlier interviews (1)").click();
  await expect(section).toContainText("Strong overall");
  await expect(decision.getByRole("definition").last()).toHaveText("PASS");
  await expect(decision.getByRole("button")).toHaveText(["Reject", "Pass"]);
});

test("nothing about interviews shows until CTRL switches them on", async ({ context, page, baseURL }) => {
  const { decision, section } = await openCandidate(context, page, baseURL!, { interviews: null });
  await expect(section).toHaveCount(0);
  await expect(decision.getByRole("button")).toHaveText(["Reject", "Pass"]);
});

test("the candidate list shows and filters by interview", async ({ context, page, baseURL }) => {
  const person = (id: string, name: string, progress: Record<string, unknown> | null) => ({
    id, name, email: `${id}@example.test`, hmDecision: "pending", sessionName: "Morning", campaignId: "k1", campaignName: "Nights", assessmentStack: ["typing"],
    results: [{ id: `r-${id}`, assessment: "typing", title: "Typing", score: "80%", numericScore: 80, assessmentStatus: "completed" }],
    interview: progress && { method: "teams", startsAt: null, changeRequested: false, result: null, ...progress },
  });
  const campaign = {
    id: "k1", documentId: "k1", name: "Nights", role: "Call handler", status: "Live", assessmentStack: ["typing"], linkedAssessmentSlugs: ["typing"], assessmentSessions: [],
    joinedCandidates: [
      person("a", "Nora New", null),
      person("b", "Wes Waiting", { status: "to_book" }),
      person("c", "Tia Time", { status: "to_book", changeRequested: true }),
      person("d", "Bo Booked", { status: "booked", startsAt: "2027-01-07T10:00:00Z" }),
      person("e", "Rhea Result", { status: "submitted", startsAt: "2026-12-01T10:00:00Z", result: "not_agreed" }),
    ],
  };
  let interviewsOn = true;
  await signIn(context, baseURL!, {
    role: "hiring_manager",
    read: (path) => (path.endsWith("/overview") ? { campaigns: [campaign], campaignDetails: [campaign], sessions: [], hasRecruitment: true, interviewsOn } : undefined),
  });
  await page.goto("/hiring-manager-dashboard/candidates");
  const journeys = page.getByRole("list", { name: "Candidate decision journey" });
  await expect(journeys).toHaveCount(5);
  // In the order of their names.
  for (const [index, text] of ["Interview bookedThu 7 Jan, 10:00", "Not sent to interview", "Result is inThe assessors didn't agree", "Needs another time", "Waiting for them to book"].entries()) {
    await expect(journeys.nth(index).getByRole("listitem").nth(1)).toContainText(`Interview${text}`);
  }
  // Not the ones waiting on the candidate or the assessors.
  await expect(page.getByText("Awaiting HM decision").locator("..").locator("..")).toContainText("3");
  await page.getByRole("combobox").filter({ hasText: "All interviews" }).click();
  await page.getByRole("option", { name: "Needs another time" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Tia Time"]);

  interviewsOn = false;
  await page.reload();
  await expect(journeys.first().getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("combobox").filter({ hasText: "All interviews" })).toHaveCount(0);
});

/** A campaign's page, with assessors and what the hiring manager has added. */
async function openCampaign(context: BrowserContext, page: Page, baseURL: string, setup: { times?: any[]; change: (call: Call, now: { times: any[] }) => Answer | undefined }) {
  const now = { times: setup.times ?? [] };
  const campaign = {
    id: "k1", documentId: "k1", name: "Nights", role: "Call handler", status: "Live", deliveryMode: "In-person", candidateCount: 0, sessions: 0, assessmentStack: [],
    nextMilestone: "", startDate: "05 Jan 2027, 09:00", endDate: "No end date", location: "Leeds", linkedAssessmentSlugs: [], assessmentSessions: [], joinedCandidates: [], access: "owner",
  };
  const free = [{ startsAt: "2027-01-07T09:00:00Z", endsAt: "2027-01-07T12:00:00Z" }];
  const changes = await signIn(context, baseURL, {
    role: "hiring_manager",
    read: (path) => {
      if (path.endsWith("/interview-settings")) return { minutes: 45, gapMinutes: 15, freeTimes: now.times.length };
      if (path.endsWith("/interview-times")) {
        return { times: now.times, assessors: [{ id: "ana", name: "Ana Assessor", free }, { id: "ben", name: "Ben Assessor", free: [] }, { id: "cat", name: "Cat Assessor", free: [] }, { id: "dan", name: "Dan Assessor", free: [] }] };
      }
      if (path.endsWith("/team")) return { access: "owner", owner: null, helpers: [], available: [], interviews: { assessors: [], available: [] } };
      if (path.endsWith("/overview")) return { campaigns: [campaign], campaignDetails: [campaign], sessions: [] };
      if (path.endsWith("/campaigns/k1")) return campaign;
    },
    change: (call) => setup.change(call, now),
  });
  await page.goto("/hiring-manager-dashboard/campaigns/k1");
  return { changes, panel: page.getByRole("region", { name: "Interview times" }) };
}

test("a hiring manager adds times, and chooses who does them", async ({ context, page, baseURL }) => {
  const person = (id: string) => ({ id, name: `${id[0].toUpperCase()}${id.slice(1)} Assessor` });
  const time = (id: string, assessors: unknown, more = {}) => ({ id, startsAt: "2027-03-22T09:00:00Z", endsAt: "2027-03-22T11:00:00Z", assessors, booked: 0, ...more });
  const { changes, panel } = await openCampaign(context, page, baseURL!, {
    change: ({ method, body }, now) => {
      if (method === "DELETE") now.times = now.times.slice(1);
      const people = body?.named?.membershipIds ?? body?.membershipIds ?? null;
      if (people?.includes("ben") && !(body.named ?? body).anyway) return { body: { data: { saved: false, notFree: ["Ben Assessor"] } } };
      if (method === "POST") now.times = [...now.times, time(`t${now.times.length + 1}`, people && people.map(person))];
      if (method === "PUT") now.times = now.times.map((one) => ({ ...one, assessors: people.map(person) }));
      return { body: { data: { saved: true, notFree: [] } } };
    },
  });
  await expect(page.getByText("There are no free times for candidates to book. Add some below, or ask the assessors to.")).toBeVisible();
  const add = panel.getByRole(...button("Add this time"));
  await expect(add).toBeDisabled();
  await panel.getByLabel("Date").fill("2027-03-22");
  await panel.getByLabel("To", { exact: true }).fill("11:00");
  await add.click();
  const row = panel.getByRole("listitem", { name: "Monday 22 March 2027, 09:00 to 11:00" });
  await expect(row).toContainText("Anyone on this campaign");
  await expect(page.getByText("1 free time for candidates to book.")).toBeVisible();

  // Two or three, and a warning about someone who hasn't said they're free.
  await panel.getByRole("radio", { name: /Two or three people I choose/ }).check();
  await panel.getByLabel("Date").fill("2027-03-29");
  await panel.getByRole("checkbox", { name: "Ana Assessor" }).check();
  await expect(add).toBeDisabled();
  await panel.getByRole("checkbox", { name: "Ben Assessor" }).check();
  await panel.getByRole("checkbox", { name: "Cat Assessor" }).check();
  await expect(panel.getByRole("checkbox", { name: "Dan Assessor" })).toBeDisabled();
  await panel.getByRole("checkbox", { name: "Cat Assessor" }).uncheck();
  await add.click();
  await expect(panel).toContainText("Ben Assessor hasn't said they're free then.");
  await panel.getByRole(...button("Go ahead anyway")).click();
  await expect(row).toHaveCount(2);
  await expect(row.last()).toContainText("Ana Assessor and Ben Assessor");

  await row.last().getByRole("button", { name: /^Change who interviews/ }).click();
  await row.last().getByRole("checkbox", { name: "Ben Assessor" }).uncheck();
  await row.last().getByRole("checkbox", { name: "Dan Assessor" }).check();
  await row.last().getByRole(...button("Save")).click();
  await expect(row.last()).toContainText("Ana Assessor and Dan Assessor");
  await row.first().getByRole("button", { name: /^Remove/ }).click();
  await expect(row).toHaveCount(1);

  await panel.getByText("When assessors say they're free").click();
  await expect(panel.getByRole("list", { name: "When assessors say they're free" }).getByText("Thu 7 Jan, 09:00 to 12:00")).toBeVisible();
  const at = (date: string) => ({ date, from: "09:00", to: "11:00", weeks: 1 });
  expect(changes.map(({ method, path, body }) => [method, path.split("/k1")[1], body])).toEqual([
    ["POST", "/interview-times", { time: at("2027-03-22"), named: { membershipIds: null, anyway: false } }],
    ["POST", "/interview-times", { time: at("2027-03-29"), named: { membershipIds: ["ana", "ben"], anyway: false } }],
    ["POST", "/interview-times", { time: at("2027-03-29"), named: { membershipIds: ["ana", "ben"], anyway: true } }],
    ["PUT", "/interview-times/t2", { membershipIds: ["ana", "dan"], anyway: false }],
    ["DELETE", "/interview-times/t1", null],
  ]);
});

test("a time someone dropped out of says so, and a refusal keeps what was chosen", async ({ context, page, baseURL }) => {
  const at = { startsAt: "2027-03-22T09:00:00Z", endsAt: "2027-03-22T11:00:00Z" };
  const { panel } = await openCampaign(context, page, baseURL!, {
    times: [{ id: "t1", ...at, assessors: [{ id: "ana", name: "Ana Assessor" }], booked: 1 }, { id: "t2", ...at, assessors: [], booked: 0 }],
    change: () => ({ status: 409, body: { error: "Ana Assessor is already down for interviews then, on 22 March." } }),
  });
  const rows = panel.getByRole("listitem", { name: "Monday 22 March 2027, 09:00 to 11:00" });
  await expect(rows.first()).toContainText("1 booked");
  await expect(rows.first()).toContainText("Only one person is left. Candidates can still book it.");
  await expect(rows.last()).toContainText("Everyone has dropped out, so candidates can't book this.");
  await rows.first().getByRole("button", { name: /^Change who interviews/ }).click();
  await expect(rows.first()).toContainText("Interviews already booked keep the people they have.");
  await rows.first().getByRole("checkbox", { name: "Cat Assessor" }).check();
  await rows.first().getByRole(...button("Save")).click();
  await expect(panel.getByRole("alert")).toHaveText("Ana Assessor is already down for interviews then, on 22 March.");
  await expect(rows.first().getByRole("checkbox", { name: "Cat Assessor" })).toBeChecked();
});

test("a campaign's interviews can be made longer", async ({ context, page, baseURL }) => {
  const { changes } = await openCampaign(context, page, baseURL!, { change: ({ body }) => ({ body: { data: { ...body, freeTimes: 8 } } }) });
  await expect(page.getByText("There are no free times for candidates to book.")).toBeVisible();
  const save = page.getByRole(...button("Save"));
  await expect(save).toBeDisabled();
  await page.getByLabel("Length in minutes").fill("60");
  await save.click();
  await expect(page.getByText("Saved. 8 free times for candidates to book.")).toBeVisible();
  expect(changes).toEqual([{ method: "PUT", path: "/hiring-manager/campaigns/k1/interview-settings", body: { minutes: 60, gapMinutes: 15 } }]);
});
