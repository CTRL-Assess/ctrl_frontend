"use client";

import { create } from "zustand";
import { clearClientSessionCache } from "@/lib/auth/client-session";
import { announceRoleChange } from "@/lib/auth/role-change";
import type { StaffRole } from "@/lib/auth/role-model";

export type MyRole = {
  id: string;
  portalRole: StaffRole;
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

const NONE = { roles: [] as MyRole[], current: null as string | null };

/** The roles of whoever is signed in, once something has asked for them. */
export const useMyRoles = create<typeof NONE & { load: () => Promise<void>; forget: () => void }>()((set) => ({
  ...NONE,
  load: async () => {
    const { current, roles } = await rolesRequest<Partial<typeof NONE>>();
    set({ current: current ?? null, roles: roles ?? [] });
  },
  // The next person to sign in on this tab has their own.
  forget: () => set(NONE),
}));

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
