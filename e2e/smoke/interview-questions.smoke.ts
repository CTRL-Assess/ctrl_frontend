import { expect, test } from "@playwright/test";
import { signIn } from "./support";

/** CTRL's page for publishing interview questions. The ones here are made up. */
const SET = {
  maxScore: 5,
  areas: [{ id: "area-1", kind: "competency", title: "Stays calm", positive: [{ id: "area-1-strong-1", text: "Made-up strong sign" }], negative: [] }],
  questions: [{ id: "question-1", areaId: "area-1", text: "Made-up question" }],
};

test("a super admin publishes the first questions, then replaces them", async ({ context, page, baseURL }) => {
  let versions: unknown[] = [];
  const changes = await signIn(context, baseURL!, {
    role: "admin",
    read: (path) => (path === "/admin/interview-questions" ? versions : []),
    change: ({ body }) => {
      versions = [{ ...body.questions, number: body.replaces + 1, publishedAt: "2027-01-05T09:00:00Z", publishedBy: "Sam Staff" }, ...versions];
      return { body: { data: { number: body.replaces + 1 } } };
    },
  });
  await page.goto("/admin/interview-questions");
  await expect(page.getByLabel("Breadcrumb").getByText("Interview questions")).toBeVisible();
  await expect(page.getByText("Nobody can fill in an interview until some are published.")).toBeVisible();
  const publish = page.getByRole("button", { name: "Publish…" });
  await publish.click();
  await expect(page.getByText("Number 1 needs a name.")).toBeVisible();
  await page.getByLabel("1. Competency or value").fill("Stays calm");
  await page.getByLabel("Questions", { exact: true }).fill("Made-up question\n\n  ");
  await publish.click();
  await expect(page.getByText('"Stays calm" needs at least one sign of a strong answer.')).toBeVisible();
  await page.getByLabel("Signs of a strong answer").fill("Made-up strong sign");
  await publish.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Version 1 is published.")).toBeVisible();
  expect(changes[0].body).toEqual({ questions: SET, replaces: 0 });

  // Nothing to publish until something changes.
  await expect(publish).toBeDisabled();
  await page.getByRole("button", { name: "Add a competency or value" }).click();
  await page.getByLabel("2. Competency or value").fill("Shows care");
  await page.getByLabel("Kind").nth(1).click();
  await page.getByRole("option", { name: "Value" }).click();
  await page.getByLabel("Questions", { exact: true }).nth(1).fill("Second made-up question\nThird made-up question");
  await page.getByLabel("Signs of a strong answer").nth(1).fill("Made-up sign");
  await page.getByRole("button", { name: "Move Shows care up" }).click();
  await publish.click();
  await expect(page.getByRole("alertdialog")).toContainText("3 questions, for every client's interviews that haven't started.");
  await page.getByRole("alertdialog").getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Version 2 is published.")).toBeVisible();
  expect(changes[1].body.replaces).toBe(1);
  expect(changes[1].body.questions.areas.map((area: any) => [area.id, area.kind, area.title])).toEqual([["area-1", "value", "Shows care"], ["area-2", "competency", "Stays calm"]]);
  expect(changes[1].body.questions.questions.map((one: any) => [one.id, one.areaId])).toEqual([["question-1", "area-1"], ["question-2", "area-1"], ["question-3", "area-2"]]);
  await page.getByText("Earlier versions (1)").click();
  await expect(page.getByText("Made-up question (Stays calm)")).toBeVisible();
});

test("what was typed stays if someone else published first", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, {
    role: "admin",
    read: (path) => (path === "/admin/interview-questions" ? [{ ...SET, number: 3, publishedAt: "2027-01-05T09:00:00Z", publishedBy: null }] : []),
    change: () => ({ status: 409, body: { error: "Someone else has published new questions. Check theirs before you publish yours." } }),
  });
  await page.goto("/admin/interview-questions");
  await page.getByLabel("1. Competency or value").fill("Stays very calm");
  await page.getByRole("button", { name: "Publish…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Someone else has published new questions.")).toBeVisible();
  await expect(page.getByLabel("1. Competency or value")).toHaveValue("Stays very calm");
});

test("other CTRL staff can't open it", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, { role: "admin_billing", read: () => [] });
  await page.goto("/admin/interview-questions");
  await expect(page.getByRole("heading", { name: "Interview questions" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Interview questions" })).toHaveCount(0);
});
