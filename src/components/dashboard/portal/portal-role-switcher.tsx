"use client";

import { useEffect, useState } from "react";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { switchRole, useMyRoles } from "@/lib/auth/my-roles";
import { onRoleChange } from "@/lib/auth/role-change";
import type { StaffRole } from "@/lib/auth/role-model";

/** The same names the screens themselves carry. */
const ROLE_NAMES: Record<StaffRole, string> = {
  hiring_manager: "Hiring manager",
  assessor: "Assessor",
  client: "Account Panel",
  admin: "Admin portal",
};

/**
 * Leaves any tab still showing the old role's screens. Otherwise something done
 * there would be done in the new role, maybe for a different client.
 */
export function useLeaveOnRoleChange() {
  useEffect(() => onRoleChange(() => window.location.assign("/dashboard")), []);
}

/**
 * Lets someone with several roles move between them, inside the account menu.
 * Only render it for them: it looks the roles up whenever the menu opens.
 */
export function PortalRoleSwitcher() {
  const { roles, current, load } = useMyRoles();
  const [loaded, setLoaded] = useState(false);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let closed = false;
    load()
      .then(() => !closed && setLoaded(true))
      .catch((problem: Error) => !closed && setError(problem.message));
    return () => {
      closed = true;
    };
  }, [load]);

  const switchTo = async (roleId: string) => {
    setSwitchingTo(roleId);
    setError(null);
    try {
      await switchRole(roleId);
    } catch (problem) {
      setError((problem as Error).message);
      setSwitchingTo(null);
    }
  };

  return (
    <>
      <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
        Switch role
      </DropdownMenuLabel>
      {!loaded && !error ? (
        <p role="status" className="px-2 py-1.5 text-sm text-muted-foreground">
          Loading your roles…
        </p>
      ) : null}
      {loaded ? (
        <DropdownMenuRadioGroup value={current ?? ""}>
          {roles.map((role) => (
            <DropdownMenuRadioItem
              key={role.id}
              value={role.id}
              className="min-h-11 cursor-pointer"
              disabled={switchingTo !== null}
              onSelect={(event) => {
                if (role.id === current) return;
                // Keep the menu open until the new role's screens load.
                event.preventDefault();
                void switchTo(role.id);
              }}
            >
              <span className="min-w-0">
                <span className="block font-medium">{ROLE_NAMES[role.portalRole]}</span>
                <span className="block break-words text-xs text-muted-foreground">
                  {switchingTo === role.id
                    ? "Switching…"
                    : (role.organizationName ?? "CTRL")}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      ) : null}
      {error ? (
        <p role="alert" className="px-2 py-1.5 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DropdownMenuSeparator />
    </>
  );
}
