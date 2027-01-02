"use client";

import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useMyRoles } from "@/lib/auth/my-roles";
import type { StaffRole } from "@/lib/auth/role-model";

/** Another role they hold at the organisation they're in now, if they have it. */
export function useOtherRole(portalRole: StaffRole) {
  const several = useAuth().user?.hasSeveralRoles === true;
  const { roles, current, load } = useMyRoles();
  useEffect(() => {
    // Without an answer there's no button, and the account menu still has the role.
    if (several) void load().catch(() => undefined);
  }, [several, load]);
  const here = roles.find(({ id }) => id === current)?.organizationId;
  return here ? roles.find((role) => role.portalRole === portalRole && role.organizationId === here) : undefined;
}
