import "server-only";

import { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import type { AppRole } from "@/lib/auth/role-model";
import { createFirebaseSupportApi } from "@/lib/firebase-support-api";
import { getCachedDomainUserContext } from "@/lib/firebase-user-context-cache";

export async function requireFirebaseSupportSession(
  ...roles: AppRole[]
) {
  const auth = await requireFirebaseSession(...roles);
  const context = await getCachedDomainUserContext({
    cacheOwner: auth.cacheOwner,
    load: () => auth.domainApi.getUserContext(auth.firebaseSessionCookie),
  });
  if (context.accountStatus !== "active") {
    throw new Error("This account isn't active");
  }
  return {
    ...auth,
    context,
    support: createFirebaseSupportApi(auth.domainApi, auth.firebaseSessionCookie),
  };
}
