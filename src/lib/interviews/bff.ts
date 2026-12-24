import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import type { AppRole } from "@/lib/auth/role-model";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

type Params = Record<string, string | string[] | undefined>;
type Method = "GET" | "POST" | "PUT" | "DELETE";

/** The API client hands back the whole answer when its data is null. */
export function dataFrom<T>(answer: T | { data: T }): T {
  const { data = answer } = (answer ?? {}) as { data?: T };
  return data as T;
}

/**
 * A route that passes one portal's interview requests on as they are. The
 * backend checks who is asking, what they may do and everything they send.
 */
export function passToBackend<P extends Params>({
  role,
  path,
  failure,
}: {
  role: AppRole;
  /** Where it goes, under /v1. Always starts with fixed parts. */
  path: (params: P) => string[];
  failure: string;
}) {
  return async (request: NextRequest, context: { params: Promise<P> }) => {
    try {
      const crossOriginResponse = rejectMutatingCrossOrigin(request);
      if (crossOriginResponse) return crossOriginResponse;

      const parts = path(await context.params);
      // Nothing that could climb out of the fixed parts, such as "..".
      if (!parts.every((part) => /^[\w-]+$/.test(part))) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const { domainApi, firebaseSessionCookie } = await requireFirebaseSession(role);
      const answer = await domainApi.request<unknown>({
        path: `/v1/${parts.join("/")}${request.nextUrl.search}`,
        method: request.method as Method,
        body: request.method === "GET" ? undefined : await request.json().catch(() => undefined),
        firebaseSessionCookie,
      });
      return NextResponse.json({ data: dataFrom(answer) }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return handleBffRouteError(error, failure);
    }
  };
}
