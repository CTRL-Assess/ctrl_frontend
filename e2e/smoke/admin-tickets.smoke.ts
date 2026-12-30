import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("CTRL sees which portal each ticket came from, with UK dates", async ({ context, page, baseURL }) => {
  const ticket = (id: string, portal: string, name: string) => ({
    id, documentId: id, ticketNumber: `CTRL-${id}`, subject: `From ${name}`, description: "Made up", category: "contact", priority: "normal", status: "open", portal, metadata: null,
    submittedBy: { id: `u${id}`, email: `${id}@example.test`, firstName: name, lastName: "Example" }, assignedTo: null, createdAt: "2026-12-29T09:05:00.000Z", updatedAt: "2026-12-29T09:05:00.000Z",
  });
  await signIn(context, baseURL!, {
    role: "admin",
    read: (path) => {
      if (path === "/support-tickets/stats") return { open: 2, in_progress: 0, awaiting_user: 0, resolved: 0, closed: 0, total: 2 };
      if (path === "/support-tickets") return [ticket("1", "hiring_manager", "Harry"), ticket("2", "candidate", "Cara")];
      return path.endsWith("/messages") ? [] : undefined;
    },
  });
  await page.goto("/admin/tickets");
  await expect(page.getByRole("button", { name: /^CTRL-2 / })).toContainText("Candidate");
  const harry = page.getByRole("button", { name: /^CTRL-1 / });
  await expect(harry).toContainText("Hiring manager");
  await harry.click();
  const panel = page.getByRole("dialog", { name: "CTRL-1" });
  await expect(panel).toContainText("Hiring manager");
  await expect(panel).toContainText("Created: 29/12/2026");
  await expect(panel).not.toContainText("hiring_manager");
});
