"use client";

import { create } from "zustand";
import { clearClientSessionCache } from "@/lib/auth/client-session";
import { announceRoleChange } from "@/lib/auth/role-change";
import { ROLE_KINDS, type RoleKind } from "@/lib/auth/role-kind";
import type { StaffRole } from "@/lib/auth/role-model";

export type MyRole = {
  id: string;
  portalRole: StaffRole;
  kind?: RoleKind;
  organizationId: string | null;
  organizationName: string | null;
};

async function rolesRequest<T>(init?: RequestInit): Promise<T> {
  const response = await fetch("/api/user/roles", {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.data) {
    throw new Error(body?.error ?? "Something went wrong. Try again.");
  }
  return body.data;
}

/** The same names the screens themselves carry. */
export const PORTAL_NAMES: Record<StaffRole, string> = {
  hiring_manager: "Hiring manager",
  assessor: "Assessor",
  client: "Account Panel",
  admin: "Admin portal",
};
const KIND_NAMES: Partial<Record<RoleKind, string>> = {
  owner: "Owner",
  finance_recruitment: "Finance and recruitment",
  finance: "Finance",
  recruitment: "Recruitment",
  account_team: "Account team",
};
/** What goes under the portal's name: which role it is there, and for whom. */
export const roleDetail = ({ kind, organizationName }: MyRole) =>
  [kind && KIND_NAMES[kind], organizationName ?? "CTRL"].filter(Boolean).join(" · ");

const inOrder = (roles: readonly MyRole[]) => {
  const place = ({ kind }: MyRole) => (kind ? ROLE_KINDS.indexOf(kind) : 0);
  return [...roles].sort((a, b) => place(a) - place(b));
};

const NONE = {
  roles: [] as MyRole[],
  current: null as string | null,
  /** What opens when they sign in. Null asks them. */
  opensFirst: null as string | null,
};

/** The roles of whoever is signed in, once something has asked for them. */
export const useMyRoles = create<typeof NONE & { load: () => Promise<void>; forget: () => void }>()((set) => ({
  ...NONE,
  load: async () => {
    const { current, opensFirst, roles } = await rolesRequest<Partial<typeof NONE>>();
    set({ current: current ?? null, opensFirst: opensFirst ?? null, roles: inOrder(roles ?? []) });
  },
  // The next person to sign in on this tab has their own.
  forget: () => set(NONE),
}));

/** Saves which role opens when they sign in, or null to be asked. */
export async function setOpensFirst(opensFirst: string | null) {
  await rolesRequest({
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ opensFirst }),
  });
  useMyRoles.setState({ opensFirst });
}

/** Moves every open tab to another of their roles. */
export async function switchRole(roleId: string) {
  await rolesRequest({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ roleId }),
  });
  announceRoleChange();
}

/** After they've been given a role here, so the menus offer it without signing in again. */
export async function pickUpNewRole() {
  clearClientSessionCache();
  // They have the role either way, and the menus catch up when the page next loads.
  await useMyRoles.getState().load().catch(() => undefined);
}
