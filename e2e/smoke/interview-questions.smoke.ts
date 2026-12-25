import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { signIn } from "./support";

/** CTRL's page for its interview question bank. The questions here are made up. */
const BANK = {
  number: 3, publishedAt: "2027-01-05T09:00:00Z", publishedBy: "Sam Staff",
  areas: [{ id: "calm", kind: "competency", title: "Stays calm" }, { id: "care", kind: "value", title: "Cares" }],
  questions: [
    { id: "Q-1", areaId: "calm", level: 1, text: "Made-up question, with a comma", positive: ["Strong sign", "Another"], negative: [] },
    { id: "Q-2", areaId: "care", level: null, text: 'Made-up "quoted" question', positive: [], negative: [] },
  ],
};

async function open(context: BrowserContext, page: Page, baseURL: string, current: object | null) {
  let data: any = { current, earlier: [] };
  const changes = await signIn(context, baseURL, {
    role: "admin",
    read: (path) => (path === "/admin/interview-questions" ? data : []),
    change: ({ body }) => {
      const number = body.replaces + 1;
      data = {
        current: { ...body.bank, number, publishedAt: "2027-01-06T09:00:00Z", publishedBy: "Sam Staff" },
        earlier: data.current ? [{ ...data.current, questions: data.current.questions.length }, ...data.earlier] : [],
      };
      return { body: { data: { number } } };
    },
  });
  await page.goto("/admin/interview-questions");
  await expect(page.getByRole("button", { name: "Publish…" })).toBeVisible();
  return changes;
}
const publish = async (page: Page, summary: string) => {
  await page.getByRole("button", { name: "Publish…" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(summary);
  await dialog.getByRole("button", { name: "Publish", exact: true }).click();
};
const upload = (page: Page, name: string, text: string | Buffer) =>
  page.getByLabel("Spreadsheet to upload").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
const questions = (page: Page) => page.getByRole("list", { name: "Questions" }).getByRole("listitem");

test("CTRL adds its first competencies and values, then questions, by hand", async ({ context, page, baseURL }) => {
  const changes = await open(context, page, baseURL!, null);
  await expect(page.getByText("No changes to publish.")).toBeVisible();
  await page.getByRole("button", { name: "Add a competency or value" }).click();
  await page.getByRole("button", { name: "Publish…" }).click();
  await expect(page.getByText("Every competency and value needs a name.")).toBeVisible();
  await page.getByLabel("Name of competency or value 1").fill("Stays calm");
  // The list can go out before any questions are written.
  await publish(page, "1 competency or value added.");
  await expect(page.getByText("Version 1 is published.")).toBeVisible();
  expect(changes[0].body).toMatchObject({ replaces: 0, bank: { areas: [{ kind: "competency", title: "Stays calm" }], questions: [] } });

  await page.getByRole("button", { name: "Add a question" }).click();
  const editor = page.getByRole("group", { name: "New question" });
  await editor.getByLabel("Question", { exact: true }).fill("Made-up question");
  await editor.getByRole("button", { name: "Done" }).click();
  await expect(editor.getByText("Choose a level.")).toBeVisible();
  // Nothing is published while a question is half written.
  await page.getByLabel("Name of competency or value 1").fill("Stays very calm");
  await page.getByRole("button", { name: "Publish…" }).click();
  await expect(page.getByText("Press Done or Cancel on the question you're writing first.")).toBeVisible();
  await page.getByLabel("Name of competency or value 1").fill("Stays calm");
  await editor.getByLabel("Level").click();
  await page.getByRole("option", { name: "Level 2" }).click();
  await editor.getByLabel("Signs of a strong answer (optional)").fill("One sign\n\n  Another sign ");
  await editor.getByRole("button", { name: "Done" }).click();
  await expect(questions(page)).toHaveText([/Made-up question.*Stays calm, level 2 · 2 signs/]);
  await publish(page, "1 question added.");
  await expect(page.getByText("Version 2 is published.")).toBeVisible();
  expect(changes[1].body).toMatchObject({ replaces: 1, bank: { questions: [{ level: 2, text: "Made-up question", positive: ["One sign", "Another sign"], negative: [] }] } });
  await page.getByText("Earlier versions (1)").click();
  await expect(page.getByText(/^Version 1, .* with 0 questions$/)).toBeVisible();
});

test("a spreadsheet adds and changes questions, and removes nothing", async ({ context, page, baseURL }) => {
  const changes = await open(context, page, baseURL!, BANK);
  // What's downloaded can be changed and sent straight back.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download", exact: true }).click()]);
  const sheet = await readFile(await download.path(), "utf8");
  expect(sheet).toBe(
    '\uFEFFReference,Competency or value,Kind,Level,Question,Signs of a strong answer,Signs of a weak answer\n' +
      'Q-1,Stays calm,Competency,1,"Made-up question, with a comma","Strong sign\nAnother",\n' +
      'Q-2,Cares,Value,,"Made-up ""quoted"" question",,',
  );
  await upload(page, "same.csv", sheet);
  await expect(page.getByText("From same.csv: Nothing has changed.")).toBeVisible();
  await expect(page.getByText("No changes to publish.")).toBeVisible();

  const rows = [
    "Reference,Competency or value,Kind,Level,Question,Signs of a strong answer,Signs of a weak answer",
    "Q-1,Stays calm,,Level 1,New wording,,",
    ",stays CALM,,3,Brand new question,\"One\r\nTwo\",Weak",
    ",Decides,Competency,,,,",
    "",
  ];
  await upload(page, "changed.csv", rows.join("\r\n"));
  await expect(page.getByText("From changed.csv: 1 question added, 1 question changed and 1 competency or value added. Nothing is removed.")).toBeVisible();
  await expect(questions(page)).toHaveText([/New wording/, /Brand new question.*Stays calm, level 3 · 3 signs/, /Made-up "quoted" question/]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(questions(page).first()).toContainText("Made-up question, with a comma");
  await upload(page, "changed.csv", rows.join("\r\n"));
  await publish(page, "1 question added, 1 question changed and 1 competency or value added.");
  await expect(page.getByText("Version 4 is published.")).toBeVisible();
  const { bank } = changes[0].body;
  expect(bank.areas.map(({ title, kind }: any) => [title, kind])).toEqual([["Stays calm", "competency"], ["Cares", "value"], ["Decides", "competency"]]);
  expect(bank.questions.slice(0, 2)).toEqual([{ id: "Q-1", areaId: "calm", level: 1, text: "New wording", positive: [], negative: [] }, BANK.questions[1]]);
  expect(bank.questions[2]).toMatchObject({ id: expect.stringMatching(/^Q-\w{8}$/), positive: ["One", "Two"], negative: ["Weak"] });
});

test("text that Excel would take for a sum comes back unchanged", async ({ context, page, baseURL }) => {
  await open(context, page, baseURL!, { ...BANK, questions: [{ ...BANK.questions[0], text: "-Made up", positive: ["=1+1"] }] });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download", exact: true }).click()]);
  const sheet = await readFile(await download.path(), "utf8");
  expect(sheet).toContain("Q-1,Stays calm,Competency,1, -Made up, =1+1,");
  await upload(page, "same.csv", sheet);
  await expect(page.getByText("From same.csv: Nothing has changed.")).toBeVisible();
});

test("an Excel file works too, and older CSV files keep their accents", async ({ context, page, baseURL }) => {
  await open(context, page, baseURL!, null);
  await page.getByLabel("Spreadsheet to upload").setInputFiles("e2e/smoke/fixtures/made-up-questions.xlsx");
  await expect(page.getByText("From made-up-questions.xlsx: 2 questions added and 2 competencies or values added.")).toBeVisible();
  await expect(questions(page)).toHaveText([/Made-up calm question.*Stays calm, level 2 · 2 signs/, /Made-up care question.*Cares · No signs/]);
  await upload(page, "old.csv", Buffer.from("Competency or value,Kind,Question\nCares,Value,Caf\xe9 question", "latin1"));
  await expect(questions(page).last()).toContainText("Café question");
});

test("a spreadsheet with mistakes changes nothing, and says where they are", async ({ context, page, baseURL }) => {
  await open(context, page, baseURL!, BANK);
  await upload(page, "wrong.csv", "Something,Else\n1,2");
  await expect(page.getByRole("alert").getByText(/^The first row needs the column names: Reference, Competency or value,/)).toBeVisible();
  await upload(page, "wrong.csv", [
    "Reference,Competency or value,Kind,Level,Question",
    ",Stays calm,,,No level",
    ",Cares,,2,Has a level",
    ",Unknown,,,Which kind",
    ",Stays calm,,4,Wrong level",
    "Q-1,Stays calm,,1,Fine",
    "Q-1,Stays calm,,1,Again",
  ].join("\n"));
  await expect(page.getByRole("alert").getByRole("listitem")).toHaveText([
    'Row 2: "Stays calm" is a competency, so add a level.',
    'Row 3: "Cares" is a value, so leave the level empty.',
    'Row 4: say if "Unknown" is a Competency or a Value.',
    'Row 5: "4" isn\'t a level. Use 1, 2 or 3.',
    "Row 7: this question is in the file twice.",
  ]);
  await expect(page.getByText("No changes to publish.")).toBeVisible();
});

test("what was changed stays if someone else published first", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, {
    role: "admin",
    read: (path) => (path === "/admin/interview-questions" ? { current: BANK, earlier: [] } : []),
    change: () => ({ status: 409, body: { error: "Someone else has published new questions. Check theirs before you publish yours." } }),
  });
  await page.goto("/admin/interview-questions");
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Remove Cares" }).click();
  await publish(page, "1 question removed and 1 competency or value removed.");
  await expect(page.getByText("Someone else has published new questions.")).toBeVisible();
  await expect(questions(page)).toHaveCount(1);
});

test("other CTRL staff can't open it", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, { role: "admin_billing", read: () => [] });
  await page.goto("/admin/interview-questions");
  await expect(page.getByRole("heading", { name: "Interview questions" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Interview questions" })).toHaveCount(0);
});
