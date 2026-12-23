import { expect, test, type Page } from "@playwright/test";

/**
 * Two assessors complete one interview on two screens. Two tabs in one browser
 * stand in for two people. The prototype is off in production, so this is
 * skipped wherever the page returns a 404.
 */
const LIST = "/demo/assessor-portal";
const ROOM = `${LIST}/room/int-1042`;
const QUESTIONS = 5;

const openQuestion = (page: Page, number: number) =>
  page.getByRole("navigation", { name: "Interview steps" }).getByRole("button", { name: `Q${number}`, exact: false }).click();

test.beforeEach(async ({ page }) => {
  const response = await page.goto(LIST);
  test.skip(response?.status() === 404, "The assessor prototype is off here");
  // The storage notice sits over the bottom of the form until it's closed.
  await page.getByRole("button", { name: "Continue", exact: true }).click();
});

async function openTwoScreens(page: Page) {
  const other = await page.context().newPage();
  await page.goto(`${ROOM}?as=alex`);
  await other.goto(`${ROOM}?as=nadia`);
  return other;
}

async function fillIn(page: Page, from = 1) {
  for (let number = from; number <= QUESTIONS; number += 1) {
    await openQuestion(page, number);
    await page.getByRole("group", { name: "Positive indicators" }).getByRole("checkbox").first().check();
    await page.getByRole("radio", { name: "4", exact: true }).check();
    await page.getByLabel("Reason for the score").fill(`Reason ${number}`);
  }
}

test("two assessors complete one interview without losing anything", async ({ page }) => {
  const errors: string[] = [];
  const alex = page;
  const nadia = await openTwoScreens(page);
  for (const screen of [alex, nadia]) {
    screen.on("pageerror", (error) => errors.push(error.message));
    screen.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  }

  // Nobody can type until they say so.
  await expect(alex.getByLabel("Notes")).not.toBeEditable();
  await alex.getByRole("button", { name: "Start typing" }).click();
  await alex.getByLabel("Notes").fill("Alex's notes");
  await expect(nadia.getByLabel("Notes")).toHaveValue("Alex's notes");
  await expect(nadia.getByLabel("Notes")).not.toBeEditable();

  // Swapping who types keeps what was written, and stops the first person.
  await nadia.getByRole("button", { name: "Take over typing" }).click();
  await nadia.getByLabel("Notes").fill("Alex's notes, then Nadia's");
  await expect(alex.getByLabel("Notes")).toHaveValue("Alex's notes, then Nadia's");
  await expect(alex.getByLabel("Notes")).not.toBeEditable();

  // It can't be submitted half done, and a refresh loses nothing.
  await nadia.getByRole("button", { name: "Finish and review" }).click();
  await expect(nadia.getByRole("button", { name: "Submit the result" })).toBeDisabled();
  await fillIn(nadia);
  await nadia.reload();
  await expect(nadia.getByLabel("Reason for the score")).toHaveValue("Reason 5");
  await nadia.getByRole("button", { name: "Review", exact: true }).click();
  await nadia.getByRole("radio", { name: "Recommended for hire" }).check();
  await nadia.getByLabel("Reason", { exact: true }).fill("Clear examples");
  await nadia.getByRole("button", { name: "Submit the result" }).click();

  // The other assessor confirms on their own screen.
  await expect(nadia.getByText("Waiting for Alex Morgan.")).toBeVisible();
  await expect(nadia.getByRole("button", { name: "Confirm the result" })).toHaveCount(0);
  await alex.getByRole("button", { name: "Confirm the result" }).click();
  await expect(nadia.getByText("Everyone has confirmed.")).toBeVisible();

  // The form is now read-only for both.
  await openQuestion(nadia, 1);
  await expect(nadia.getByLabel("Notes")).toHaveValue("Alex's notes, then Nadia's");
  await expect(nadia.getByLabel("Notes")).not.toBeEditable();

  // A correction needs a reason, keeps the original and is confirmed again.
  await openQuestion(alex, 1);
  await alex.getByRole("button", { name: /^Review/ }).first().click();
  await alex.getByRole("button", { name: "Correct this record" }).click();
  await expect(alex.getByRole("button", { name: "Start correcting" })).toBeDisabled();
  await alex.getByLabel("Why does it need correcting?").fill("Wrong score for question 1");
  await alex.getByRole("button", { name: "Start correcting" }).click();
  await openQuestion(alex, 1);
  await alex.getByRole("radio", { name: "2", exact: true }).check();
  await alex.getByRole("button", { name: "Finish and review" }).click();
  await alex.getByRole("button", { name: "Submit the result" }).click();
  await expect(nadia.getByRole("button", { name: "Confirm the result" })).toBeVisible();
  await alex.getByText("See the original").click();
  await expect(alex.getByRole("listitem").filter({ hasText: "Wrong score for question 1" }).getByText("Score 4")).toHaveCount(QUESTIONS);

  expect(errors).toEqual([]);
});

test("when they don't agree, each view is recorded", async ({ page }) => {
  const nadia = await openTwoScreens(page);
  await page.getByRole("button", { name: "Start typing" }).click();
  await fillIn(page);
  await page.getByRole("button", { name: "Finish and review" }).click();
  await page.getByRole("radio", { name: "We don't agree" }).check();
  await page.getByLabel("Reason", { exact: true }).fill("Split on question 2");
  await page.getByRole("button", { name: "Submit the result" }).click();

  for (const [screen, choice] of [[page, "Recommended for hire"], [nadia, "Not recommended"]] as const) {
    await screen.getByRole("radio", { name: choice }).check();
    await screen.getByLabel("Your reason").fill(`Because: ${choice}`);
    await screen.getByRole("button", { name: "Save your view" }).click();
  }

  await expect(page.getByText("Because: Not recommended")).toBeVisible();
  await expect(nadia.getByText("Because: Recommended for hire")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Not agreed" })).toBeVisible();
});

test("a decided interview can't be changed", async ({ page }) => {
  await page.goto(`${LIST}/room/int-1039`);
  await expect(page.getByText("The hiring manager has decided")).toBeVisible();
  await expect(page.getByRole("button", { name: "Correct this record" })).toHaveCount(0);
});
