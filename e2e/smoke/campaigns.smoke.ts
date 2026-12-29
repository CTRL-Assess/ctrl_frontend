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
    await expect(page.getByText("of 40 expected")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create session" })).toHaveCount(0);
    await page.getByRole("button", { name: "Go live" }).click();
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

  test("locks assessments once someone has started", async ({ page }) => {
    await open(page, "?edit=c1", campaign({ status: "Live", assessmentsLocked: true }));
    await expect(page.getByText(/A candidate has started/)).toBeVisible();
    await expect(page.getByLabel("Weighting")).toHaveCount(0);
  });

  test("says who is affected before deleting", async ({ page }) => {
    const calls = await open(
      page,
      "?campaign=c1",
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
