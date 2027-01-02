import { expect, test, type Page } from "@playwright/test";
import { signIn, type Answer } from "./support";

/**
 * Notes on a candidate, for hiring managers and recruitment. The API is made
 * up here and remembers what was written, so nothing is saved.
 */
type Note = { documentId: string; content: string; authorRole: string; authorName: string; createdAt: string; editedAt: string | null; earlier: { content: string; createdAt: string }[]; canEdit: boolean };
const note = (id: string, content: string, more: Partial<Note> = {}): Note => ({
  documentId: id, content, authorRole: "hiring_manager", authorName: "Harry Manager", createdAt: `2026-12-2${id.at(-1)}T10:00:00Z`, editedAt: null, earlier: [], canEdit: true, ...more,
});
const report = (hmDecision: string) => ({
  sessionId: "a1", candidate: { documentId: "u2", name: "Cara Candidate", email: "cara@example.test" },
  campaign: { documentId: "k1", name: "Nights", role: "Call handler", resolvedStackSummary: null, assessmentStack: ["typing"] },
  assessmentSession: null, compositeScore: null, hmDecision, hmDecisionNote: null, hasRecruitment: true, hiring: null, interviews: null, results: [],
});
const PORTALS = { hiring_manager: "/hiring-manager", client: "/client" } as const;

async function open(page: Page, baseURL: string, notes: Note[] | Error, { role = "hiring_manager", decision = "pending", refuse }: { role?: keyof typeof PORTALS; decision?: string; refuse?: () => Answer | undefined } = {}) {
  let kept = notes;
  const path = `${PORTALS[role]}/shared-candidates/a1/notes`;
  const changes = await signIn(page.context(), baseURL, {
    role,
    read: (asked) => {
      if (asked === path) return kept;
      if (asked.endsWith("/report")) return report(decision);
      if (asked === "/client/access") return { membershipId: "m1", isOwner: false, areas: ["final_candidates"] };
      if (asked === "/client/dashboard") return { summary: { client: { documentId: "o1", name: "Northshire Control" }, seats: null, candidatesToPickUp: 1, activeContract: null }, accessCodes: [], hiringManagers: [], portalUsers: [] };
      if (asked === "/client/shared-candidates") return [{ documentId: "a1", id: "a1", candidateName: "Cara Candidate", candidateEmail: "cara@example.test", campaignName: "Nights", role: "Call handler", steps: [{ step: "passed_on", reason: null, by: "Harry Manager", at: "2026-12-20T10:00:00Z" }] }];
      return undefined;
    },
    change: ({ method, path: asked, body }) => {
      const refused = refuse?.();
      if (refused) return refused;
      const now = "2026-12-29T14:20:00Z";
      if (method === "POST" && asked === path) return { status: 201, body: { data: { ...note("n9", body.content), createdAt: now, authorRole: role } } };
      if (method === "PUT" && asked.startsWith(path)) return { body: { data: { documentId: `${asked.split("/").at(-1)}-2`, content: body.content, editedAt: now } } };
      return undefined;
    },
  });
  // This year's dates leave the year out, so the test needs to stay in theirs.
  await page.clock.setFixedTime(new Date("2026-12-29T15:00:00Z"));
  await page.goto(role === "client" ? "/client-dashboard/candidates?step=passed_on&person=a1" : "/hiring-manager-dashboard/candidates/a1");
  const box = page.getByRole("region", { name: "Notes" });
  await expect(box).toBeVisible();
  return { box, changes, set: (next: Note[]) => (kept = next) };
}
const words = (box: ReturnType<Page["getByRole"]>) => box.getByRole("list", { name: "Notes", exact: true }).locator("> li");

test("a hiring manager can write notes before deciding, and sees everyone's", async ({ page, baseURL }) => {
  const { box, changes } = await open(page, baseURL!, [
    note("n4", "Start date agreed", { authorName: "Rita Recruiter", authorRole: "client", canEdit: false }), note("n3", "Third"), note("n2", "Second"), note("n1", "First"),
  ]);
  await expect(box).toContainText("Recruitment can read these if you pass Cara Candidate on.");
  await expect(words(box)).toHaveCount(3);
  await expect(words(box).first()).toContainText("Rita Recruiter, recruitment");
  await expect(words(box).first().getByRole("button")).toHaveCount(0);
  await box.getByRole("button", { name: "Show all 4 notes" }).click();
  await expect(words(box)).toHaveCount(4);

  await expect(box.getByRole("button", { name: "Add note" })).toBeDisabled();
  await box.getByLabel("Write a note").fill("  Calm on the phone ");
  await box.getByRole("button", { name: "Add note" }).click();
  await expect(words(box).first()).toContainText("Calm on the phone");
  await expect(words(box).first()).toContainText("29 Dec, 14:20");
  await expect(box.getByLabel("Write a note")).toHaveValue("");
  expect(changes).toEqual([{ method: "POST", path: "/hiring-manager/shared-candidates/a1/notes", body: { content: "Calm on the phone" } }]);
});

test("a note can be corrected, and what it said before can be read", async ({ page, baseURL }) => {
  const { box, changes } = await open(page, baseURL!, [note("n1", "Clam on the phone")]);
  const only = words(box).first();
  const edit = only.getByRole("button", { name: /^Edit your/ });
  await edit.click();
  await expect(only.getByLabel("Your note")).toBeFocused();
  await only.getByRole("button", { name: "Cancel" }).click();
  await expect(edit).toBeFocused();

  await edit.click();
  await only.getByLabel("Your note").fill("Calm on the phone");
  await only.getByRole("button", { name: "Save" }).click();
  await expect(only).toContainText("Calm on the phone");
  await expect(only).not.toContainText("Clam");
  await only.getByRole("button", { name: /^Edited 29 Dec, 14:20/ }).click();
  await expect(only.getByRole("list", { name: "What it said before" })).toContainText("Clam on the phone");

  // Again, which changes the newest version.
  await edit.click();
  await only.getByLabel("Your note").fill("Calm and clear");
  await only.getByRole("button", { name: "Save" }).click();
  await expect(only.getByRole("list", { name: "What it said before" }).getByRole("listitem")).toHaveText([/Calm on the phone/, /Clam on the phone/]);
  expect(changes.map(({ path }) => path.split("/").at(-1))).toEqual(["n1", "n1-2"]);
});

test("nobody loses what they wrote if it can't be saved", async ({ page, baseURL }) => {
  let broken = true;
  const { box, set } = await open(page, baseURL!, [note("n1", "First")], { refuse: () => (broken ? { status: 409, body: { error: "This note was already changed somewhere else" } } : undefined) });
  await box.getByLabel("Write a note").fill("Worth keeping");
  await box.getByRole("button", { name: "Add note" }).click();
  await expect(box.getByRole("alert")).toBeVisible();
  await expect(box.getByLabel("Write a note")).toHaveValue("Worth keeping");
  broken = false;
  await box.getByRole("button", { name: "Add note" }).click();
  await expect(words(box).first()).toContainText("Worth keeping");
  await expect(box.getByRole("alert")).toHaveCount(0);

  // Changed in another tab: their words stay until they cancel, and then they see the newer note.
  broken = true;
  set([note("n1-2", "Newer", { createdAt: "2026-12-21T10:00:00Z", editedAt: "2026-12-29T09:00:00Z", earlier: [{ content: "First", createdAt: "2026-12-21T10:00:00Z" }] })]);
  const first = words(box).last();
  await first.getByRole("button", { name: /^Edit/ }).click();
  await first.getByLabel("Your note").fill("My change");
  await first.getByRole("button", { name: "Save" }).click();
  await expect(first.getByRole("alert")).toHaveText("This note was already changed somewhere else");
  await expect(first.getByLabel("Your note")).toHaveValue("My change");
  await first.getByRole("button", { name: "Cancel" }).click();
  await expect(words(box)).toHaveCount(1);
  await expect(words(box)).toContainText("Newer");
});

test("notes that can't be loaded can be tried again", async ({ page, baseURL }) => {
  const { box, set } = await open(page, baseURL!, new Error("We couldn't load the notes"));
  await expect(box.getByRole("alert")).toContainText("We couldn't load the notes");
  set([note("n1", "Back again")]);
  await box.getByRole("button", { name: "Try again" }).click();
  await expect(words(box)).toContainText("Back again");
});

for (const [decision, text] of [
  ["approved", "Recruitment can read these too."],
  ["rejected", "Recruitment can't read these, because you rejected Cara Candidate."],
] as const) {
  test(`it says who can read notes on someone ${decision}`, async ({ page, baseURL }) => {
    const { box } = await open(page, baseURL!, [], { decision });
    await expect(box).toContainText(text);
    await expect(box.getByLabel("Write a note")).toBeVisible();
  });
}

test("recruitment can correct their own notes, and read what others said before", async ({ page, baseURL }) => {
  const { box, changes } = await open(page, baseURL!, [
    note("n2", "Start date agread", { authorName: "Rita Recruiter", authorRole: "client" }),
    note("n1", "Calm", { canEdit: false, editedAt: "2026-12-22T09:00:00Z", earlier: [{ content: "Clam", createdAt: "2026-12-21T10:00:00Z" }] }),
  ], { role: "client" });
  await expect(box).toContainText("Hiring managers and recruitment can both read these.");
  await expect(box.getByRole("button", { name: /^Edit your/ })).toHaveCount(1);
  await words(box).last().getByRole("button", { name: /^Edited/ }).click();
  await expect(words(box).last()).toContainText("Clam");
  await words(box).first().getByRole("button", { name: /^Edit your/ }).click();
  await box.getByLabel("Your note").fill("Start date agreed");
  await box.getByRole("button", { name: "Save" }).click();
  await expect(words(box).first()).toContainText("Start date agreed");
  expect(changes).toEqual([{ method: "PUT", path: "/client/shared-candidates/a1/notes/n2", body: { content: "Start date agreed" } }]);
});
