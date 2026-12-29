import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("someone waiting in the room can be let in to start", async ({ context, page, baseURL }) => {
  const candidate = (id: string, name: string, status: string) => ({
    id, name, email: `${id}@example.test`, status, inviteStatus: "started", hasStartedAssessment: status === "active", results: [],
  });
  const session = {
    id: "s1", documentId: "s1", name: "Morning", campaign: "Nights", type: "In-person", status: "Live", date: "01 Dec 2026, 09:00",
    startsAt: "2026-12-01T09:00:00Z", location: "Leeds", candidateCount: 2, candidateLimit: 10, accessMode: "code", accessValue: "Configured securely",
    pendingInvites: [], candidates: [candidate("w", "Wes Waiting", "locked"), candidate("a", "Ana Active", "active")],
  };
  const campaign = {
    id: "k1", documentId: "k1", name: "Nights", role: "Call handler", status: "Live", deliveryMode: "In-person", location: "Leeds",
    assessmentStack: ["typing"], linkedAssessmentSlugs: ["typing"], assessmentSessions: [session], joinedCandidates: [],
  };
  const changes = await signIn(context, baseURL!, {
    role: "hiring_manager",
    read: (path) => {
      if (path.endsWith("/overview")) return { campaigns: [campaign], campaignDetails: [campaign], sessions: [session], hasRecruitment: true, interviewsOn: false };
      if (path.endsWith("/campaigns/k1")) return campaign;
      if (path.endsWith("/sessions/s1")) return session;
      return undefined;
    },
    change: () => {
      session.candidates[0].status = "active";
      return { body: { data: {} } };
    },
  });
  await page.goto("/hiring-manager-dashboard/campaigns/k1/sessions/s1");
  await expect(page.getByRole("heading", { level: 1, name: "Morning" })).toBeVisible();
  await expect(page.getByText("Wes Waiting is waiting to start")).toBeVisible();
  await expect(page.getByText("Ana Active is waiting to start")).toHaveCount(0);
  await page.getByRole("button", { name: "Unlock assessments for Wes Waiting" }).click();
  await expect(page.getByText("Wes Waiting is waiting to start")).toHaveCount(0);
  expect(changes.map(({ method, path }) => `${method} ${path}`)).toEqual([expect.stringMatching(/^POST .*\/candidate-sessions\/w\/unlock$/)]);
});

test("when nothing loads, no page says there's nothing to do", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, { role: "hiring_manager", read: (path) => (path.endsWith("/overview") ? new Error("Made-up problem.") : undefined) });
  for (const path of ["", "/campaigns", "/candidates"]) {
    await page.goto(`/hiring-manager-dashboard${path}`);
    await expect(page.getByRole("alert").filter({ hasText: "Made-up problem." })).toBeVisible();
    await expect(page.getByText(/Nobody is waiting|Nobody here now|No campaigns yet|No candidates yet|Create your first campaign|^0( candidates)?$/)).toHaveCount(0);
  }
});

test("scores show in the room as they're marked, and someone can be removed before they start", async ({ context, page, baseURL }) => {
  const marked = { id: "r1", assessment: "typing", title: "Typing", score: "64%", numericScore: 64, assessmentStatus: "completed", passed: false, metrics: { configuredThreshold: 70 } };
  const person = (id: string, name: string, results: unknown[]) => ({
    id, name, email: `${id}@example.test`, status: "active", inviteStatus: "started", hasStartedAssessment: results.length > 0, results,
  });
  const session = {
    id: "s1", documentId: "s1", name: "Morning", campaign: "Nights", type: "In-person", status: "Live", date: "01 Dec 2026, 09:00",
    startsAt: "2026-12-01T09:00:00Z", location: "Leeds", candidateCount: 2, candidateLimit: 10, accessMode: "code", accessValue: "Configured securely",
    pendingInvites: [], candidates: [person("a", "Ana Active", [marked]), person("n", "Nia New", [])],
  };
  const campaign = {
    id: "k1", documentId: "k1", name: "Nights", role: "Call handler", status: "Live", deliveryMode: "In-person", location: "Leeds",
    assessmentStack: ["typing", "call-simulation"], linkedAssessmentSlugs: ["typing", "call-simulation"], assessmentSessions: [session], joinedCandidates: [],
  };
  const changes = await signIn(context, baseURL!, {
    role: "hiring_manager",
    read: (path) => (path.endsWith("/overview") ? { campaigns: [campaign], campaignDetails: [campaign], sessions: [session], hasRecruitment: true, interviewsOn: false } : undefined),
    change: () => ({ body: { data: {} } }),
  });
  await page.goto("/hiring-manager-dashboard/campaigns/k1/sessions/s1");
  const ana = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Ana Active" }) });
  await expect(ana).toContainText("1 of 2 done");
  await expect(ana).toContainText("64Pass mark 70");
  await expect(ana).toContainText("Not started");
  await expect(ana.getByRole("button")).toHaveCount(0);
  await expect(page.getByText("Scores aren't final until someone finishes everything.")).toBeVisible();

  await page.getByRole("button", { name: "Remove Nia New" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Remove Nia New from this session?" });
  await expect(dialog.getByRole("button", { name: "Remove" })).toBeDisabled();
  await dialog.getByLabel("Why are you removing them?").fill("Made-up reason");
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect.poll(() => changes.length).toBe(1);
  expect(JSON.stringify(changes[0].body)).toContain("Made-up reason");
});

test("the portal has one light and one dark, and the switch changes and keeps them", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, { role: "hiring_manager", read: (path) => (path.endsWith("/overview") ? { campaigns: [], campaignDetails: [], sessions: [], hasRecruitment: true, interviewsOn: false } : undefined) });
  await page.goto("/hiring-manager-dashboard");
  // An older choice opens in the nearest of the two.
  await page.evaluate(() => localStorage.setItem("ctrl-accessibility-settings", JSON.stringify({ theme: "parchment" })));
  await page.reload();
  const html = page.locator("html");
  const dark = page.getByRole("switch", { name: "Dark colours" });
  await expect(html).toHaveAttribute("data-ctrl-theme", "daylight");
  await expect(dark).not.toBeChecked();
  // In development, a Next.js badge covers this corner, so use the keyboard.
  await dark.press("Space");
  await expect(html).toHaveAttribute("data-ctrl-theme", "slate");
  await expect(dark).toBeChecked();
  await page.reload();
  await expect(html).toHaveAttribute("data-ctrl-theme", "slate");
  await expect(dark).toBeChecked();
  await page.getByRole("button", { name: "Display", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Colour theme" }).getByRole("radio")).toHaveText([/^Light/, /^Dark/]);
});
