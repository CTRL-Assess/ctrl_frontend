import { expect, test, type Page } from "@playwright/test";

/**
 * A hiring manager runs a campaign without the client. The screens are the real
 * ones; the API is made up here, so nothing is saved. The page only exists in
 * development, so this is skipped anywhere else.
 */
const SCREENS = "/demo/hiring-manager-campaigns";

const campaign = (changes: Record<string, unknown> = {}) => ({
  id: "c1",
  documentId: "c1",
  name: "Night call handlers",
  role: "Call handler",
  status: "Draft",
  deliveryMode: "In-person",
  candidateCount: 0,
  sessions: 0,
  assessmentStack: ["typing", "prioritisation"],
  assessmentSettings: null,
  resolvedStackSummary: {
    assessments: [
      { documentId: "a1", slug: "typing", displayName: "Typing", weight: 70 },
      { documentId: "a2", slug: "prioritisation", displayName: "Prioritisation", weight: 30 },
    ],
    weightsTotal: 100,
    resolvedAt: "2026-12-20T10:00:00Z",
  },
  nextMilestone: "Ready to go live",
  startDate: "05 Jan 2027, 09:00",
  startsOn: "2027-01-05T09:00:00Z",
  endDate: "No end date",
  endsOn: null,
  location: "Leeds",
  site: "Leeds",
  expectedCandidates: 40,
  unfinishedCandidates: 0,
  assessmentsLocked: false,
  assessmentReleaseIds: { typing: "typing-1.0.0", prioritisation: "prioritisation-1.0.0" },
  linkedAssessmentSlugs: ["typing", "prioritisation"],
  assessmentSessions: [],
  joinedCandidates: [],
  ...changes,
});

type Call = { method: string; path: string; body: any };

/** Answers the screens' requests, remembering every change they ask for. */
async function open(page: Page, query: string, current = campaign()) {
  const calls: Call[] = [];
  await page.route("**/api/hiring-manager/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/hiring-manager", "").replace(/\/$/, "");
    if (request.method() !== "GET") {
      calls.push({
        method: request.method(),
        path,
        body: request.postData() ? request.postDataJSON() : null,
      });
      if (path.endsWith("/go-live")) Object.assign(current, { status: "Live" });
      return route.fulfill({
        json: {
          data: {
            campaign: {
              ...current,
              status: request.postData()?.includes('"goLive":true') ? "Live" : "Draft",
            },
          },
        },
      });
    }
    return route.fulfill({
      json: {
        data:
          path === "/overview"
            ? { campaigns: [current], campaignDetails: [current], sessions: [] }
            : path.endsWith("/team")
              ? { access: "owner", owner: null, helpers: [], available: [] }
              : current,
      },
    });
  });
  await page.goto(`${SCREENS}${query}`);
  // It covers the buttons at the bottom of the form.
  await page.getByRole("button", { name: "Dismiss storage notice" }).click();
  return calls;
}

async function fillDetails(page: Page) {
  await page.getByLabel("Campaign name").fill("Spring intake");
  await page.getByLabel("Role title").fill("Dispatcher");
  await page.getByLabel("Planned start date").fill("2030-04-01");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Site or location").fill("York");
}

test.describe("campaigns without client approval", () => {
  test.beforeEach(async ({ page }) => {
    const response = await page.request.get(SCREENS);
    test.skip(response.status() === 404, "The preview page only exists in development");
  });

  test("saves a draft before assessments are chosen", async ({ page }) => {
    const calls = await open(page, "?create=1");
    await expect(page.getByRole("button", { name: "Save as draft" })).toBeDisabled();
    await fillDetails(page);
    await page.getByRole("button", { name: "Check and go live" }).click();
    await expect(page.getByRole("button", { name: "Go live", exact: true })).toBeDisabled();
    await expect(page.getByText("Choose at least one assessment")).toBeVisible();
    await page.getByRole("button", { name: "Save as draft" }).click();

    await expect.poll(() => calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/campaigns",
      body: {
        name: "Spring intake",
        jobRole: "Dispatcher",
        location: "York",
        endDate: null,
        assessmentDocumentIds: [],
        goLive: false,
      },
    });
  });

  test("goes live from the form once assessments are chosen", async ({ page }) => {
    const calls = await open(page, "?create=1");
    await fillDetails(page);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    const typing = page.getByRole("checkbox", { name: /Typing/ });
    const empty = await typing.evaluate((box) => getComputedStyle(box).backgroundColor);
    await typing.check();
    // A tick has to be seen, not only set.
    expect(await typing.evaluate((box) => getComputedStyle(box).backgroundColor)).not.toBe(empty);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Go live", exact: true }).click();

    await expect.poll(() => calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({
      assessmentDocumentIds: ["typing"],
      assessmentSettings: { weights: { typing: 100 } },
      goLive: true,
    });
  });

  test("puts a draft live, which unlocks sessions", async ({ page }) => {
    const calls = await open(page, "?campaign=c1");
    await page.getByRole("button", { name: "Candidates 0" }).click();
    await expect(page.getByText("of 40 expected")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create session" })).toHaveCount(0);
    const goLive = page.getByRole("button", { name: "Go live" });
    const dialog = page.getByRole("alertdialog", { name: /^Go live with .+\?$/ });
    await goLive.click();
    await expect(dialog).toContainText("You can't turn it back into a draft, or change how it's delivered.");
    await dialog.getByRole("button", { name: "Not yet" }).click();
    await expect(dialog).toHaveCount(0);
    expect(calls).toEqual([]);
    await goLive.click();
    await dialog.getByRole("button", { name: "Go live" }).click();
    await expect(page.getByRole("button", { name: "Create session" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Go live" })).toHaveCount(0);
    expect(calls).toMatchObject([{ method: "POST", path: "/campaigns/c1/go-live" }]);
  });

  test("won't put a draft live without assessments", async ({ page }) => {
    await open(
      page,
      "?campaign=c1",
      campaign({ assessmentStack: [], linkedAssessmentSlugs: [], resolvedStackSummary: null }),
    );
    await expect(page.getByRole("button", { name: "Go live" })).toBeDisabled();
    await expect(page.getByText("Choose the assessments")).toBeVisible();
  });

  test("edits a live campaign, sending only what changed", async ({ page }) => {
    const calls = await open(page, "?edit=c1", campaign({ status: "Live", sessions: 2 }));
    await expect(page.getByLabel("Planned start date")).toHaveValue("2027-01-05");
    await expect(page.getByRole("button", { name: /^Remote/ })).toBeDisabled();
    await page.getByLabel("Campaign name").fill("Night team");
    await page.getByLabel("End date (optional)").fill("2027-03-31");
    await page.getByRole("button", { name: "Save changes" }).click();

    await expect.poll(() => calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/campaigns/c1" });
    expect(Object.keys(calls[0].body).sort()).toEqual(["endDate", "name"]);
  });

  test("keeps the saved weights when assessments are edited", async ({ page }) => {
    const calls = await open(page, "?edit=c1", campaign({ status: "Live" }));
    await expect(page.getByLabel("Weighting").first()).toHaveValue("70");
    await page.getByLabel("Weighting").first().fill("60");
    await page.getByRole("button", { name: "Save changes" }).click();

    await expect.poll(() => calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "PUT",
      path: "/campaigns/c1/assessment-stack",
      body: {
        assessmentSettings: {
          weights: { typing: 60, prioritisation: 40 },
          typing: { version: "1.0.0" },
        },
      },
    });
  });

  test("saves a pass mark on its own, and shows the saved one", async ({ page }) => {
    const calls = await open(page, "?edit=c1", campaign({ assessmentPassMarks: { typing: 80, prioritisation: null } }));
    const typing = page.getByLabel("Pass mark for Typing");
    await expect(typing).toHaveValue("80");
    // CTRL's own, because nobody has set one.
    const prioritisation = page.getByLabel("Pass mark for Prioritisation");
    await expect(prioritisation).toHaveValue("65");
    await prioritisation.fill("50");
    await expect(page.getByText("Enter a whole number from 55 to 100.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
    await prioritisation.fill("60");
    await expect(page.getByText("This is lower than CTRL's pass mark of 65.")).toBeVisible();
    await page.getByRole("button", { name: "Save changes" }).click();

    await expect.poll(() => calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "PUT",
      path: "/campaigns/c1/assessment-stack",
      body: { assessmentSettings: { weights: { typing: 70, prioritisation: 30 }, typing: { threshold: 80 }, prioritisation: { threshold: 60 } } },
    });
  });

  test("copies an earlier campaign and its interview setup, but not its name or dates", async ({ page }) => {
    const area = { id: "a1", kind: "value", title: "Public service", level: null };
    const question = (id: string) => ({ id, areaId: "a1", text: `Question ${id}`, from: "ctrl", positive: [], negative: [] });
    const saved: { path: string; body: any }[] = [];
    const calls = await open(
      page,
      "",
      campaign({ status: "Live", assessmentsLocked: true, assessmentPassMarks: { typing: 75, prioritisation: 60 }, assessmentReleaseIds: { typing: "typing-0.9.0", prioritisation: "prioritisation-1.0.0" } }),
    );
    await page.route("**/api/hiring-manager/campaigns/*/interview-*", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (route.request().method() === "PUT") saved.push({ path, body: route.request().postDataJSON() });
      return route.fulfill({
        json: {
          data: path.includes("settings")
            ? { minutes: 50, gapMinutes: 10, freeTimes: 0, questionsChosen: true }
            : { minutes: 50, bank: { areas: [area], questions: [{ ...question("q1"), level: null }] }, own: [], locked: false, copyFrom: [], set: { id: "s1", areas: [area], questions: [question("q1"), question("q2")] } },
        },
      });
    });
    await page.route("**/api/hiring-manager/overview", (route) =>
      route.fulfill({ json: { data: { campaigns: [campaign()], campaignDetails: [campaign()], sessions: [], interviewsOn: true } } }));
    await page.goto(`${SCREENS}?create=1&copy=c1`);
    await expect(page.getByText("Copied from Night call handlers")).toBeVisible();
    await expect(page.getByText(/The version of Typing it used is no longer available/)).toBeVisible();
    await expect(page.getByLabel("Campaign name")).toHaveValue("");
    await expect(page.getByLabel("Role title")).toHaveValue("Call handler");
    await expect(page.getByLabel("Planned start date")).toHaveValue("");
    await page.getByLabel("Campaign name").fill("Nights again");
    await page.getByLabel("Planned start date").fill("2030-04-01");
    await page.getByRole("button", { name: "Save as draft" }).click();

    await expect.poll(() => calls.length).toBeGreaterThan(0);
    expect(calls[0]).toMatchObject({
      path: "/campaigns",
      body: { name: "Nights again", jobRole: "Call handler", location: "Leeds", assessmentSettings: { weights: { typing: 70, prioritisation: 30 }, typing: { threshold: 75 }, prioritisation: { threshold: 60 } } },
    });
    await expect.poll(() => saved.length).toBe(2);
    expect(saved.find(({ path }) => path.includes("questions"))!.body.chosen.questions).toEqual([{ from: "ctrl", id: "q1" }]);
    expect(saved.find(({ path }) => path.includes("settings"))!.body).toEqual({ minutes: 50, gapMinutes: 10 });
    await expect(page).toHaveURL(/interviews(=|%3D)1/);
  });

  test("locks assessments once someone has started", async ({ page }) => {
    await open(page, "?edit=c1", campaign({ status: "Live", assessmentsLocked: true }));
    await expect(page.getByText(/Someone has started/)).toBeVisible();
    await expect(page.getByLabel("Weighting")).toHaveCount(0);
  });

  test("says who is affected before deleting", async ({ page }) => {
    const calls = await open(
      page,
      "?campaign=c1&tab=setup",
      campaign({ status: "Live", unfinishedCandidates: 3 }),
    );
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    const warning = page.getByRole("alertdialog");
    await expect(warning).toContainText("3 candidates haven't finished yet.");
    await expect(warning).toContainText("Results are kept until their deletion date.");
    await warning.getByRole("button", { name: "Keep campaign" }).click();
    expect(calls).toEqual([]);

    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await warning.getByRole("button", { name: "Delete campaign" }).click();
    await expect.poll(() => calls).toMatchObject([{ method: "DELETE", path: "/campaigns/c1" }]);
  });
});
