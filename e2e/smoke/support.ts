import { test, type BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";

export type Role = "assessor" | "hiring_manager" | "client" | "candidate" | "admin" | "admin_billing";
export type Call = { method: string; path: string; body: any };
export type Answer = { status?: number; body?: unknown };
export type Setup = {
  role: Role;
  /** What each page asks for. An error refuses it. */
  read: (path: string, query: URLSearchParams) => unknown;
  change?: (call: Call) => Answer | undefined;
  /** More about who is signed in. */
  user?: object;
};

/**
 * Signs in with a made-up session and answers the website's own API from the
 * test, so nothing is saved. Gives back every change the page sent.
 */
export async function signIn(context: BrowserContext, baseURL: string, { role, read, change, user }: Setup) {
  const secret = process.env.NEXTAUTH_SECRET;
  test.skip(!secret, "Needs the same NEXTAUTH_SECRET as the server");
  await context.addCookies([
    {
      name: "next-auth.session-token",
      value: await encode({ secret: secret!, token: { sub: "u1", role, totpEnabled: true, lastActivity: Math.floor(Date.now() / 1000) } }),
      url: baseURL,
    },
  ]);
  const changes: Call[] = [];
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const path = pathname.replace("/api", "").replace(/\/$/, "");
    if (request.method() !== "GET") {
      const call = { method: request.method(), path, body: request.postData() ? request.postDataJSON() : null };
      const { status = 200, body = { data: {} } } = change?.(call) ?? {};
      if (/^\/(client|hiring-manager|assessor|candidate|admin)\//.test(path)) changes.push(call);
      return route.fulfill({ status, json: body });
    }
    if (path === "/auth/session") {
      return route.fulfill({ json: { user: { id: "u1", email: "me@example.test", role, totpEnabled: true, ...user }, expires: "2030-01-01T00:00:00Z" } });
    }
    if (path === "/user/profile") return route.fulfill({ json: { id: "u1", hasCompletedEqualityMonitoring: true } });
    const answer = read(path, searchParams);
    if (answer instanceof Error) return route.fulfill({ status: 403, json: { error: answer.message } });
    return route.fulfill({ json: { data: answer === undefined ? [] : answer } });
  });
  await context.addInitScript(() => localStorage.setItem("ctrl-storage-notice-dismissed-at", new Date().toISOString()));
  return changes;
}
