import { expect, test } from "@playwright/test";
import { signIn } from "./support";

for (const [type, words] of [["In-person", "If they're in the room, unlock their assessments."], ["Remote", "Unlock their assessments so they can start."]]) test(`someone waiting can be let in to start: ${type}`, async ({ context, page, baseURL }) => {
  const candidate = (id: string, name: string, status: string) => ({
    id, name, email: `${id}@example.test`, status, inviteStatus: "started", hasStartedAssessment: status === "active", results: [],
  });
  const session = {
    id: "s1", documentId: "s1", name: "Morning", campaign: "Nights", type, status: "Live", date: "01 Dec 2026, 09:00",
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
  await expect(page.getByText(words)).toBeVisible();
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
    pendingInvites: [], candidates: [person("a", "Ana Active", [marked]), person("n", "Nia New", []), person("f", "Fay Finished", [{ ...marked, id: "r2", numericScore: 80, passed: true }, { ...marked, id: "r3", assessment: "call-simulation", title: "Call simulation", numericScore: 90, passed: true }])],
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
  // The overall score waits until everything is marked.
  await expect(ana).not.toContainText("Overall");
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Fay Finished" }) })).toContainText("Overall score 85");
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
  await page.getByRole("button", { name: "Accessibility", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Colour theme" }).getByRole("radio")).toHaveText([/^Light/, /^Dark/]);
});

test("people can be invited by email from the campaign, without opening the session", async ({ context, page, baseURL }) => {
  const session = (id: string, name: string, more = {}) => ({
    id, documentId: id, name, campaign: "Nights", type: "In-person", status: "Upcoming", date: "05 Jan 2027, 09:00", startsAt: "2027-01-05T09:00:00Z", location: "Leeds",
    candidateCount: 0, candidateLimit: 10, accessMode: "code", accessValue: "Configured securely", pendingInvites: [] as object[], candidates: [], ...more,
  });
  const morning = session("s1", "Morning");
  const campaign = {
    id: "k1", documentId: "k1", name: "Nights", role: "Call handler", status: "Live", deliveryMode: "In-person", location: "Leeds",
    assessmentStack: ["typing"], linkedAssessmentSlugs: ["typing"], joinedCandidates: [],
    assessmentSessions: [morning, session("s2", "Afternoon", { candidateCount: 10 }), session("s3", "Last week", { status: "Closed" })],
  };
  let refuse = true;
  const changes = await signIn(context, baseURL!, {
    role: "hiring_manager",
    read: (path) => {
      if (path.endsWith("/overview")) return { campaigns: [campaign], campaignDetails: [campaign], sessions: [], hasRecruitment: true, interviewsOn: false };
      if (path.endsWith("/join-link")) return { accessCode: "aB3-dE5_gH7", joinUrl: "https://example.test/join" };
      return path.endsWith("/campaigns/k1") ? campaign : undefined;
    },
    change: ({ path, body }) => {
      if (!path.endsWith("/invite-candidates")) return undefined;
      if (refuse) return { status: 500, body: { error: "Made-up problem." } };
      morning.pendingInvites = body.emails.map((email: string) => ({ id: email, email, inviteStatus: "invited" }));
      return { body: { data: { sent: body.emails, failed: [], queued: true } } };
    },
  });
  await page.goto("/hiring-manager-dashboard/campaigns/k1?tab=sessions");
  // Not for a session that has ended.
  await expect(page.getByRole("button", { name: /^Invite by email/ })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Copy join link" })).toHaveCount(0);

  // Both buttons are inside the code's box, and copying works without showing it first.
  await expect(page.getByRole("button", { name: "Reveal session access code" })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Copy code" })).toHaveCount(2);
  const reveal = page.getByRole("button", { name: "Reveal session access code" }).first();
  const width = () => page.getByRole("button", { name: "Copy code" }).first().evaluate((button) => Math.round(button.parentElement!.getBoundingClientRect().width));
  const hidden = await width();
  await reveal.click();
  await expect(page.getByText("aB3-dE5_gH7")).toBeVisible();
  // The box doesn't change size.
  expect(await width()).toBe(hidden);

  await page.getByRole("button", { name: "Invite by email to Morning" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite people to Morning" });
  await expect(dialog).toContainText("10 places left");
  await dialog.getByLabel("Email addresses").fill("ana@example.test, ben@example.test");
  // Clicking beside it doesn't lose what they typed.
  await page.mouse.click(5, 5);
  await dialog.getByRole("button", { name: /^Send invite/ }).click();
  await expect(dialog).toContainText("Made-up problem.");
  await expect(dialog.getByLabel("Email addresses")).toHaveValue("ana@example.test, ben@example.test");
  refuse = false;
  await dialog.getByRole("button", { name: /^Send invite/ }).click();
  await expect(dialog).toContainText("Added 2 invites.");
  await expect(dialog.getByRole("listitem").filter({ hasText: "ana@example.test" })).toContainText("Invited, not joined yet");
  expect(changes.at(-1)).toMatchObject({ path: "/hiring-manager/sessions/s1/invite-candidates", body: { emails: ["ana@example.test", "ben@example.test"] } });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: "Invite by email to Afternoon" }).click();
  await expect(page.getByRole("dialog")).toContainText("This session is full.");
});

test("a field's title starts inside it, then shrinks and moves up", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, { role: "hiring_manager", read: (path) => (path.endsWith("/overview") ? { campaigns: [], campaignDetails: [], sessions: [], hasRecruitment: true, interviewsOn: false } : undefined) });
  await page.goto("/hiring-manager-dashboard/campaigns/create");
  const small = (title: string) => page.locator(".ctrl-field > label", { hasText: title }).evaluate((label) => getComputedStyle(label).transform !== "none");
  const name = page.getByLabel("Campaign name");
  await expect(name).toBeVisible();
  expect(await small("Campaign name")).toBe(false);
  await name.click();
  await expect.poll(() => small("Campaign name")).toBe(true);
  // Leaving it empty puts the title back; filling it in keeps it small.
  await page.getByLabel("Role title").click();
  await expect.poll(() => small("Campaign name")).toBe(false);
  await name.fill("Nights");
  await page.getByLabel("Role title").click();
  await expect.poll(() => small("Campaign name")).toBe(true);
  // Dates do the same, and a field that already has something in it starts small.
  expect(await small("Expected candidates")).toBe(true);
  expect(await small("Planned start date")).toBe(false);
  await page.getByLabel("Planned start date").fill("2027-03-01");
  await expect.poll(() => small("Planned start date")).toBe(true);
});

test("the page looks for news within about a minute, whenever they last refreshed it", async ({ context, page, baseURL }) => {
  await page.clock.install();
  let asked = 0;
  await signIn(context, baseURL!, {
    role: "hiring_manager",
    read: (path) => {
      if (!path.endsWith("/overview")) return undefined;
      asked += 1;
      return { campaigns: [], campaignDetails: [], sessions: [], hasRecruitment: true, interviewsOn: false };
    },
  });
  await page.goto("/hiring-manager-dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.clock.runFor(20_000);
  const before = asked;
  await page.getByRole("button", { name: /^Refresh/ }).press("Enter");
  await expect.poll(() => asked).toBe(before + 1);
  await page.clock.runFor(76_000);
  await expect.poll(() => asked).toBe(before + 2);
});
