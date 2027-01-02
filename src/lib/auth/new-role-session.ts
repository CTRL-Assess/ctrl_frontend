import "server-only";

import type { NextResponse } from "next/server";
import { attachFirebaseSessionProjection } from "@/lib/auth/firebase-session-projection";
import type { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import { portalUserContextCacheKey } from "@/lib/firebase-user-context-cache";
import { portalServerCacheDel } from "@/lib/portal-server-cache";

/** Updates the session of someone who has just been given a role, so they can switch to it. */
export async function attachNewRole(
  response: NextResponse,
  { cacheOwner, domainApi, firebaseSessionCookie }: Pick<Awaited<ReturnType<typeof requireFirebaseSession>>, "cacheOwner" | "domainApi" | "firebaseSessionCookie">,
) {
  try {
    await portalServerCacheDel(portalUserContextCacheKey(cacheOwner));
    await attachFirebaseSessionProjection(response, await domainApi.getUserContext(firebaseSessionCookie));
  } catch (error) {
    // They have the role now, so it mustn't look as if that failed. Signing in again picks it up.
    console.warn("Couldn't refresh the session after giving a role", error);
  }
  return response;
}
