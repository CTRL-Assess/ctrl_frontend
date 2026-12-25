import "server-only";

import { getServerSession } from "next-auth/next";

import { authOptions } from "@/lib/auth/next-auth-options";
import { BffAuthError } from "@/lib/auth/bff-route-errors";
import { createDomainApi } from "@/lib/domain-api";
import { getFirebaseSessionCookie } from "@/lib/firebase-session-server";
import {
  isElevatedAdminPortalRole,
  resolveAppRole,
  type AppRole,
  type AdminPortalRoleType,
} from "@/lib/auth/role-model";

/**
 * Authentication helper for BFF routes. The domain Function re-verifies
 * this opaque Firebase session cookie.
 */
export async function requireFirebaseSession(
  ...roles: (AppRole | AdminPortalRoleType)[]
) {
  const [session, firebaseSessionCookie] = await Promise.all([
    getServerSession(authOptions),
    getFirebaseSessionCookie(),
  ]);

  if (
    !session?.user?.id ||
    session.user.authProvider !== "firebase" ||
    !firebaseSessionCookie
  ) {
    throw new BffAuthError("Authentication required", 401);
  }

  const role = resolveAppRole(session.user.role);
  if (!role) {
    throw new BffAuthError("Authentication required", 401);
  }
  if (
    roles.length > 0 &&
    !(roles.includes("admin") && isElevatedAdminPortalRole(session.user.role)) &&
    !roles.includes(role)
  ) {
    throw new BffAuthError(`${roles.join(" or ")} access required`, 403);
  }

  const firebaseUid = String(session.user.firebaseUid ?? session.user.id);
  const { roleId } = session.user;
  return {
    session,
    firebaseSessionCookie,
    domainApi: createDomainApi({ role: roleId }),
    firebaseUid,
    /** Whose cached screens these are. One person sees different data in each role. */
    cacheOwner: roleId ? `${firebaseUid}:${roleId}` : firebaseUid,
  };
}

/**
 * Provisioning endpoints intentionally work before an application user or
 * NextAuth projection exists. The private Function verifies the Firebase
 * session, email verification, invitation/bootstrap scope and second factor.
 */
export async function requireFirebaseProvisioningSession() {
  const firebaseSessionCookie = await getFirebaseSessionCookie();
  if (!firebaseSessionCookie) {
    throw new BffAuthError("Authentication required", 401);
  }
  return {
    firebaseSessionCookie,
    domainApi: createDomainApi(),
  };
}
