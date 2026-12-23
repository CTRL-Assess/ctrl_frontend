import {
  hasAdminPermission,
  isAdminPortalRoleType,
  isRestrictedAdminRoleType,
  isSuperAdminRoleType,
  normalizeAdminPortalRoleType,
  type AdminPermission,
  type AdminPortalRoleType,
} from "@/lib/auth/admin-portal-permissions";

export const APP_ROLES = [
  "candidate",
  "hiring_manager",
  "assessor",
  "client",
  "admin",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

/** The roles one login can hold together and switch between. */
export type StaffRole = Exclude<AppRole, "candidate">;

const ROLE_ALIASES: Record<string, AppRole | AdminPortalRoleType> = {
  candidate: "candidate",
  candidates: "candidate",
  recruiter: "hiring_manager",
  recruiting: "hiring_manager",
  hiring_manager: "hiring_manager",
  "hiring-manager": "hiring_manager",
  hiringmanager: "hiring_manager",
  assessor: "assessor",
  client: "client",
  customer: "client",
  buyer: "client",
  admin: "admin",
  administrator: "admin",
  ctrl_admin: "admin",
  super_admin: "admin",
  admin_restricted: "admin_restricted",
  admin_ops: "admin_ops",
  admin_billing: "admin_billing",
  admin_support: "admin_support",
  admin_support_ops: "admin_support_ops",
  admin_support_billing: "admin_support_billing",
  admin_ops_billing: "admin_ops_billing",
  admin_support_ops_billing: "admin_support_ops_billing",
};

export const normalizeRoleLabel = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, "_");

function roleFromString(value: string): AppRole | AdminPortalRoleType | null {
  const normalized = normalizeRoleLabel(value);
  return ROLE_ALIASES[normalized] ?? null;
}

/** Returns null when the role cannot be mapped to a known portal role. */
export const resolveAppRole = (role: unknown): AppRole | AdminPortalRoleType | null => {
  if (typeof role === "string" && role.trim().length > 0) {
    return roleFromString(role);
  }

  if (
    role &&
    typeof role === "object" &&
    "type" in role &&
    typeof (role as { type?: unknown }).type === "string"
  ) {
    return resolveAppRole((role as { type: string }).type);
  }

  if (
    role &&
    typeof role === "object" &&
    "name" in role &&
    typeof (role as { name?: unknown }).name === "string"
  ) {
    return resolveAppRole((role as { name: string }).name);
  }

  return null;
};

/** Session/login role — preserves scoped admin types. Null when unknown. */
export const resolveSessionRole = (role: unknown): string | null => {
  return normalizeAdminPortalRoleType(role) ?? resolveAppRole(role);
};

export const isAdminPortalRole = (role: unknown) => {
  return isAdminPortalRoleType(role);
};

/** Elevated admin portal access — excludes the fail-closed recovery role. */
export const isElevatedAdminPortalRole = (role: unknown) => {
  return isAdminPortalRoleType(role) && !isRestrictedAdminRoleType(role);
};

export const isAdminRole = (role: unknown) => {
  return isElevatedAdminPortalRole(role);
};

export const roleSupportsTotp = (role: unknown) => {
  const resolved = resolveAppRole(role);
  return (
    isAdminPortalRole(role) ||
    resolved === "client" ||
    resolved === "hiring_manager" ||
    resolved === "assessor" ||
    resolved === "candidate"
  );
};

export const isSuperAdminRole = (role: unknown) => {
  return isSuperAdminRoleType(role);
};

export const hasAdminPortalPermission = (
  role: unknown,
  permission: AdminPermission,
) => hasAdminPermission(role, permission);

const DEV_SEEDED_ROLE_BY_EMAIL: Record<string, AppRole | AdminPortalRoleType> = {
  "candidate.demo@ctrl.local": "candidate",
  "recruiter.demo@ctrl.local": "hiring_manager",
  "client.demo@ctrl.local": "client",
  "admin.demo@ctrl.local": "admin",
};

export const inferDevSeededRole = (email?: string | null): AppRole | AdminPortalRoleType | null => {
  if (process.env.NODE_ENV === "production") return null;
  if (!email) return null;
  return DEV_SEEDED_ROLE_BY_EMAIL[email.trim().toLowerCase()] ?? null;
};

/** Where a role starts. A role this website doesn't know has to sign in again. */
export const routeForRole = (role: unknown): string => {
  if (isRestrictedAdminRoleType(role)) {
    return "/profile";
  }
  if (isElevatedAdminPortalRole(role)) {
    return "/admin";
  }

  switch (resolveAppRole(role)) {
    case "hiring_manager":
      return "/hiring-manager-dashboard";
    case "assessor":
      return "/assessor-dashboard";
    case "client":
      return "/client-dashboard";
    case "candidate":
      return "/candidate-dashboard/";
    default:
      return "/auth/login";
  }
};

export { type AdminPermission, type AdminPortalRoleType, isRestrictedAdminRoleType };
