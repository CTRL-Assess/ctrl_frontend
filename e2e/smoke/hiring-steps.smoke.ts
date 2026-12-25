import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";

/**
 * Recruitment's page for people who were passed on, and what the hiring manager
 * sees of it. These are the real pages, signed in with a made-up session. The
 * API is made up here, so nothing is saved or sent.
 */
type Step = { step: string; reason: string | null; by: string | null; at: string };
const at = "2026-12-20T10:00:00Z";
const passedOn: Step = { step: "passed_on", reason: null, by: "Harry Manager", at };
const checks: Step = { step: "checks_in_progress", reason: null, by: "Rita Recruiter", at };
const candidate = (id: string, candidateName: string, steps: Step[]) => ({
  documentId: id, id, candidateName, candidateEmail: `${id}@example.test`, campaignName: "Nights", role: "Call handler", steps,
});

type Setup = {
  role: "client" | "hiring_manager";
  read: Record<string, unknown>;
  /** What a change answers. Nothing means it worked. */
  change?: (path: string, body: any) => { status?: number; body: unknown };
};
async function signIn(context: BrowserContext, baseURL: string, { role, read, change }: Setup) {
  const secret = process.env.NEXTAUTH_SECRET;
  test.skip(!secret, "Needs the same NEXTAUTH_SECRET as the server");
  await context.addCookies([
    {
      name: "next-auth.session-token",
      value: await encode({ secret: secret!, token: { sub: "u1", role, totpEnabled: true, lastActivity: Math.floor(Date.now() / 1000) } }),
      url: baseURL,
    },
  ]);
  const changes: Array<{ path: string; body: any }> = [];
  const answers: Record<string, unknown> = {
    "/auth/session": { user: { id: "u1", email: "me@example.test", role, totpEnabled: true }, expires: "2030-01-01T00:00:00Z" },
    "/user/profile": { id: "u1", hasCompletedEqualityMonitoring: true },
    ...read,
  };
  await context.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api", "").replace(/\/$/, "");
    if (request.method() !== "GET") {
      const body = request.postData() ? request.postDataJSON() : null;
      const answer = change?.(path, body) ?? { body: { data: {} } };
      if (/^\/(client|hiring-manager)\//.test(path)) changes.push({ path, body });
      return route.fulfill({ status: answer.status ?? 200, json: answer.body });
    }
    const answer = path in answers ? answers[path] : { data: [] };
    return route.fulfill({ json: typeof answer === "function" ? answer() : answer });
  });
  await context.addInitScript(() => localStorage.setItem("ctrl-storage-notice-dismissed-at", new Date().toISOString()));
  return changes;
}

/** Recruitment's page, with a backend that remembers where everyone is. */
async function recruitment(context: BrowserContext, page: Page, baseURL: string, refuse?: string) {
  let people = [
    candidate("a1", "Paula Pass", [passedOn]),
    candidate("a2", "Quinn Quick", [passedOn, checks]),
    candidate("a3", "Holly Hired", [passedOn, checks, { ...checks, step: "hired" }]),
  ];
  const changes = await signIn(context, baseURL, {
    role: "client",
    read: {
      "/client/access": { data: { membershipId: "m1", isOwner: false, areas: ["final_candidates"] } },
      "/client/dashboard": {
        data: {
          summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: null, candidatesToPickUp: 1, activeContract: null },
          accessCodes: [], hiringManagers: [], portalUsers: [],
        },
      },
      "/client/shared-candidates": () => ({ data: people }),
      "/client/shared-candidates/a1/message-templates": {
        data: {
          inperson: { subject: "Come in", body: "Dear Paula Pass" },
          phone: { subject: "A call", body: "Dear Paula Pass" },
          not_proceeding: { subject: "Your application", body: "We won't be taking it further." },
        },
      },
    },
    change: (path, body) => {
      const id = path.split("/")[3];
      if (refuse) {
        people = people.filter((person) => person.id !== id);
        return { status: 404, body: { error: refuse } };
      }
      const person = people.find((one) => one.id === id)!;
      const steps = [...person.steps, { step: body.step, reason: body.reason ?? null, by: "Rita Recruiter", at }];
      people = people.map((one) => (one.id === id ? { ...one, steps } : one));
      return { body: { data: { steps, changed: true } } };
    },
  });
  await page.goto("/client-dashboard/candidates");
  const card = (name: string) => page.getByRole("list", { name: "Final candidates" }).getByRole("listitem", { name });
  await expect(card("Paula Pass")).toBeVisible();
  return { card, changes };
}

test("recruitment takes someone from passed on to hired", async ({ context, page, baseURL }) => {
  const { card, changes } = await recruitment(context, page, baseURL!);
  const paula = card("Paula Pass");
  const history = paula.getByRole("list", { name: "What has happened" });
  await expect(history).toHaveText("Ready for recruitment · Harry Manager · 20 Dec 2026");
  await expect(paula.getByRole("button", { name: "Mark as hired" })).toHaveCount(0);

  await paula.getByRole("button", { name: "Start checks" }).click();
  await paula.getByRole("button", { name: "Mark as hired" }).click();
  await expect(history.getByRole("listitem")).toHaveText([
    /^Ready for recruitment/,
    "Checks in progress · Rita Recruiter · 20 Dec 2026",
    "Hired · Rita Recruiter · 20 Dec 2026",
  ]);
  await expect(paula.getByRole("button", { name: "Not proceeding" })).toHaveCount(0);
  expect(changes.map(({ body }) => body)).toEqual([{ step: "checks_in_progress" }, { step: "hired" }]);

  // Both steps can be undone.
  await paula.getByRole("button", { name: "Undo hired" }).click();
  await paula.getByRole("button", { name: "Stop checks" }).click();
  await expect(history).toContainText("Checks stopped");
  await expect(paula.getByRole("button", { name: "Start checks" })).toBeVisible();
});

test("closing someone needs a reason, and offers a message for them", async ({ context, page, baseURL }) => {
  const { card, changes } = await recruitment(context, page, baseURL!);
  await card("Paula Pass").getByRole("button", { name: "Not proceeding" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("The candidate isn't told");
  // A fixed list, so nobody can write down what a background check found.
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Not proceeding" })).toBeDisabled();
  await dialog.getByRole("radio", { name: "The candidate withdrew" }).check();
  await dialog.getByRole("button", { name: "Not proceeding" }).click();
  await expect(dialog).toHaveCount(0);
  expect(changes).toEqual([
    { path: "/client/shared-candidates/a1/step", body: { step: "not_proceeding", reason: "candidate_withdrew" } },
  ]);
  await expect(card("Paula Pass")).toContainText("Not proceeding · The candidate withdrew · Rita Recruiter");

  await card("Paula Pass").getByRole("button", { name: "Send message" }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Your application");
});

test("the list can be narrowed to one step", async ({ context, page, baseURL }) => {
  const { card } = await recruitment(context, page, baseURL!);
  const show = page.getByRole("group", { name: "Show" });
  await show.getByRole("button", { name: "Hired 1" }).click();
  await expect(card("Holly Hired")).toBeVisible();
  await expect(card("Paula Pass")).toHaveCount(0);
  await show.getByRole("button", { name: "Not proceeding 0" }).click();
  await expect(page.getByText("Nobody is at this step.")).toBeVisible();
});

test("someone the hiring manager took back leaves the list", async ({ context, page, baseURL }) => {
  const { card } = await recruitment(context, page, baseURL!, "Candidate not found");
  await card("Paula Pass").getByRole("button", { name: "Not proceeding" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("radio", { name: "Another reason" }).check();
  await dialog.getByRole("button", { name: "Not proceeding" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Candidate not found");
  await dialog.getByRole("button", { name: "Go back" }).click();
  await expect(card("Paula Pass")).toHaveCount(0);
  await expect(card("Quinn Quick")).toBeVisible();
});

/** The hiring manager's report on someone they passed. */
async function managerReport(context: BrowserContext, page: Page, baseURL: string, more: Record<string, unknown>) {
  await signIn(context, baseURL, {
    role: "hiring_manager",
    read: {
      "/hiring-manager/candidate-sessions/a1/report": {
        data: {
          sessionId: "a1",
          candidate: { documentId: "u2", name: "Paula Pass", email: "a1@example.test" },
          campaign: { documentId: "k1", name: "Nights", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["typing"] },
          assessmentSession: null, compositeScore: 80, hmDecision: "approved",
          results: [{ id: "r1", assessment: "typing", title: "Typing", score: "80%", numericScore: 80, assessmentStatus: "completed", passed: true }],
          hasRecruitment: true, ...more,
        },
      },
    },
  });
  await page.goto("/hiring-manager-dashboard/candidates/a1");
  return page.getByRole("region", { name: "Hiring decision" });
}

test("a pass can be taken back until recruitment starts", async ({ context, page, baseURL }) => {
  const decision = await managerReport(context, page, baseURL!, { hiring: passedOn });
  await expect(decision).toContainText("You can change your mind until they start checks.");
  await expect(decision.getByRole("button", { name: "Change decision" })).toBeVisible();
});

test("after that the hiring manager sees where recruitment is", async ({ context, page, baseURL }) => {
  const decision = await managerReport(context, page, baseURL!, { hiring: checks });
  await expect(decision).toContainText("Recruitment: Checks in progress · Rita Recruiter · 20 Dec 2026");
  await expect(decision.getByRole("button", { name: "Change decision" })).toHaveCount(0);
});

test("hiring managers are warned when a pass would reach nobody", async ({ context, page, baseURL }) => {
  const decision = await managerReport(context, page, baseURL!, { hiring: null, hmDecision: "pending", hasRecruitment: false });
  await expect(decision.getByText(/Nobody at your organisation can see candidates you pass on/)).toBeVisible();
  await expect(decision.getByRole("button", { name: "Pass" })).toBeEnabled();
});
