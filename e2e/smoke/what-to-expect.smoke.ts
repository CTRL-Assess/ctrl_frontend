import { expect, test } from "@playwright/test";
import { signIn } from "./support";

/**
 * A candidate finding out what an assessment needs before they start it. These
 * are the real pages, signed in with a made-up session and a made-up API.
 */
const assessment = (slug: string, name: string, status: string, more = {}) => ({
  documentId: slug, slug, name, status, isAvailable: status === "available", retakeAllowed: false, completedAt: null, ...more,
});
const session = (assessments: ReturnType<typeof assessment>[]) => [{
  documentId: "s1", mode: "remote", portalStatus: "in_progress", completion: { completed: 1, total: assessments.length },
  campaign: { documentId: "c1", name: "Night call handlers", jobRole: "Call handler" }, assessments,
}];

for (const [device, width, height] of [["desktop", 1280, 900], ["phone", 390, 700]] as const) {
  test(`what to expect opens for each assessment they can still take, on a ${device}`, async ({ context, page, baseURL }) => {
    await page.setViewportSize({ width, height });
    await signIn(context, baseURL!, {
      role: "candidate",
      read: (path) => path === "/candidate/workspace" ? session([
        assessment("typing", "Typing", "completed"),
        assessment("situational-judgement", "Situational judgement", "available"),
        assessment("call-simulation", "Simulated call", "locked"),
        assessment("prioritisation", "Prioritisation judgement", "abandoned"),
      ]) : undefined,
    });
    await page.goto("/candidate-dashboard?session=s1");
    const button = (name: string) => page.getByRole("button", { name: `What to expect: ${name}` });
    await expect(button("Situational judgement")).toBeVisible();
    await expect(button("Simulated call")).toBeVisible();
    await expect(button("Typing")).toHaveCount(0);
    await expect(button("Prioritisation judgement")).toHaveCount(0);

    await button("Situational judgement").click();
    const popUp = page.getByRole("dialog", { name: "Situational judgement" });
    await expect(popUp).toContainText("Takes about 30–40 minutes");
    await expect(popUp).toContainText("You can't use a phone or tablet.");
    await expect(popUp).not.toContainText("Headphones");
    const box = (await popUp.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    await popUp.getByRole("button", { name: "Close" }).first().click();
    await expect(popUp).toBeHidden();
    await expect(button("Situational judgement")).toBeFocused();

    // A locked one still says what it is, and that it needs sound.
    await button("Simulated call").click();
    await expect(page.getByRole("dialog", { name: "Simulated call" })).toContainText("Headphones or speakers");
    await expect(page.getByRole("dialog", { name: "Simulated call" })).toContainText("One practice call and two assessed calls.");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Start still goes through the checks. A phone can't take one, so it says so instead.
    if (device === "phone") {
      await expect(page.getByText("You'll need a laptop or desktop computer.")).toBeVisible();
      await expect(page.getByRole("button", { name: /^Start/ })).toHaveCount(0);
    } else {
      await page.getByRole("button", { name: "Start assessment" }).click();
      await expect(page.getByRole("alertdialog", { name: "Situational judgement" })).toBeVisible();
    }
  });
}

test("someone allowed to take it again can still see what to expect", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!, {
    role: "candidate",
    read: (path) => path === "/candidate/workspace" ? session([assessment("typing", "Typing", "completed", { retakeAllowed: true })]) : undefined,
  });
  await page.goto("/candidate-dashboard?session=s1");
  await expect(page.getByRole("button", { name: "Take again" })).toBeVisible();
  await page.getByRole("button", { name: "What to expect: Typing" }).click();
  await expect(page.getByRole("dialog", { name: "Typing" })).toContainText("Type three timed passages.");
});
