import "server-only";

import type { NextResponse } from "next/server";

import {
  attachSessionCookie,
  encodeSessionToken,
} from "@/lib/auth/session-config";
import { BffAuthError } from "@/lib/auth/bff-route-errors";
import { resolveAppRole } from "@/lib/auth/role-model";
import { mapPlatformRolesToAdminPortalRole } from "@/lib/auth/admin-portal-permissions";
import type { FirebaseDomainUserContext } from "@/lib/firebase-domain-api";
import { splitDisplayName } from "@/lib/portal-user-label";

/**
 * Project the NextAuth session role from domain user context.
 * Firebase collapses all platform admins to portalRole "admin"; map the
 * underlying platformRoles onto the scoped admin portal matrix so nav/BFF
 * checks match domainApi permission boundaries.
 */
export function resolveFirebaseSessionRole(
  userContext: Pick<
    FirebaseDomainUserContext,
    "portalRole" | "platformRoles"
  >,
): string {
  if (userContext.portalRole !== "admin") {
    return userContext.portalRole;
  }
  if (userContext.platformRoles && userContext.platformRoles.length > 0) {
    return mapPlatformRolesToAdminPortalRole(userContext.platformRoles);
  }
  // Fail-closed: portalRole=admin without trusted platformRoles must not
  // inherit the super-admin BFF matrix.
  return "admin_restricted";
}

/** They have several roles and haven't said which opens when they sign in. */
export const asksWhichPortal = ({ defaultRoleId, roles = [] }: Pick<FirebaseDomainUserContext, "defaultRoleId" | "roles">) =>
  !defaultRoleId && roles.filter(({ portalRole }) => resolveAppRole(portalRole)).length > 1;

export async function attachFirebaseSessionProjection(
  response: NextResponse,
  userContext: FirebaseDomainUserContext,
  options: { secondFactorSatisfied: boolean } = {
    secondFactorSatisfied: userContext.secondFactorSatisfied === true,
  },
): Promise<void> {
  const role = resolveFirebaseSessionRole(userContext);
  if (!resolveAppRole(role)) {
    // The backend can add a role before this website has screens for it.
    throw new BffAuthError(
      "Your role can't be opened on this website yet. Contact CTRL Support.",
      403,
    );
  }
  const { firstName, lastName } = splitDisplayName(userContext.displayName);
  const token = await encodeSessionToken({
    id: userContext.userId,
    email: userContext.email,
    role,
    roleId: userContext.roleId,
    hasSeveralRoles: (userContext.roles?.length ?? 0) > 1,
    roleOrganizationName: userContext.roles?.find(
      ({ id }) => id === userContext.roleId,
    )?.organizationName,
    authProvider: "firebase",
    firebaseUid: userContext.firebaseUid,
    organization: userContext.organizationId,
    firstName,
    lastName,
    totpEnabled: options.secondFactorSatisfied,
  });
  attachSessionCookie(response, token);
}
