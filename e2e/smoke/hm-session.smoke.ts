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
