import { NextResponse } from "next/server";
import type { AppRole, AdminPortalRoleType } from "@/lib/auth/role-model";
import { isElevatedAdminPortalRole, resolveAppRole } from "@/lib/auth/role-model";

type PortalApiRule = {
  prefix: string;
  role: AppRole | AdminPortalRoleType | "admin_portal";
};

const PORTAL_API_RULES: PortalApiRule[] = [
  { prefix: "/api/hiring-manager", role: "hiring_manager" },
  { prefix: "/api/assessor", role: "assessor" },
  { prefix: "/api/client", role: "client" },
  { prefix: "/api/admin", role: "admin_portal" },
  { prefix: "/api/candidate", role: "candidate" },
];

const AUTHENTICATED_API_PREFIXES = ["/api/user"];

export function guardPortalApiRoute(
  pathname: string,
  hasToken: boolean,
  tokenRole: unknown
): NextResponse | null {
  const rule = PORTAL_API_RULES.find(({ prefix }) => pathname.startsWith(prefix));
  if (!rule) return null;

  if (!hasToken) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const role = resolveAppRole(tokenRole);

  if (!role) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  if (rule.role === "admin_portal") {
    if (!isElevatedAdminPortalRole(tokenRole)) {
      return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
    }
    return null;
  }

  if (role !== rule.role) {
    return NextResponse.json(
      { error: `${rule.role.replace("_", " ")} access required` },
      { status: 403 }
    );
  }

  return null;
}

/** Requires an authenticated session for non-role-scoped user BFF routes. */
export function guardAuthenticatedApiRoute(
  pathname: string,
  hasToken: boolean,
): NextResponse | null {
  const matched = AUTHENTICATED_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (!matched) return null;

  if (!hasToken) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  return null;
}

const ASSESSMENT_API_PREFIX = '/api/assessment';

/** Requires any authenticated portal user for assessment BFF routes. */
export function guardAssessmentApiRoute(
  pathname: string,
  hasToken: boolean,
): NextResponse | null {
  if (!pathname.startsWith(ASSESSMENT_API_PREFIX)) return null;

  if (!hasToken) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  return null;
}
