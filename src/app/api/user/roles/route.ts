import { NextResponse } from "next/server";

import { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import { attachFirebaseSessionProjection } from "@/lib/auth/firebase-session-projection";
import { handleBffRouteError } from "@/lib/auth/bff-route-errors";
import { roleKind } from "@/lib/auth/role-kind";
import { resolveAppRole } from "@/lib/auth/role-model";
import { createDomainApi } from "@/lib/domain-api";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

/** A membership's id, or "admin" for CTRL staff. */
const ROLE_ID = /^(admin|[0-9a-f-]{36})$/i;

/** The roles this person can switch between. */
export async function GET() {
  try {
    const { session, firebaseSessionCookie } = await requireFirebaseSession();
    // Asked without a role, so someone whose role in use was taken away can
    // still move to another one.
    const { defaultRoleId, roles = [] } =
      await createDomainApi().getUserContext(firebaseSessionCookie);
    return NextResponse.json(
      {
        data: {
          current: session.user.roleId ?? null,
          opensFirst: defaultRoleId ?? null,
          roles: roles
            .filter((role) => resolveAppRole(role.portalRole))
            .map(({ id, portalRole, organizationId, organizationName, membershipRole, clientAreas }) => ({
              id,
              portalRole,
              kind: roleKind(membershipRole, clientAreas),
              organizationId: organizationId ?? null,
              organizationName: organizationName ?? null,
            })),
        },
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load your roles");
  }
}

/** Switches to another role. The backend refuses one the person doesn't hold. */
export async function POST(request: Request) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { session, firebaseSessionCookie } = await requireFirebaseSession();
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "user:switch-role",
      actorId: String(session.user.id),
      limit: 30,
    });
    if (rateLimited) return rateLimited;

    const body = (await request.json().catch(() => null)) as {
      roleId?: unknown;
    } | null;
    if (typeof body?.roleId !== "string" || !ROLE_ID.test(body.roleId)) {
      return NextResponse.json({ error: "Choose a role" }, { status: 400 });
    }

    const userContext = await createDomainApi({
      role: body.roleId,
    }).getUserContext(firebaseSessionCookie);
    const response = NextResponse.json({ data: { roleId: body.roleId } });
    await attachFirebaseSessionProjection(response, userContext);
    return response;
  } catch (error) {
    return handleBffRouteError(error, "We couldn't switch your role");
  }
}

/** Which role opens when they sign in. Null asks them each time. */
export async function PUT(request: Request) {
  try {
    const crossOriginResponse = rejectMutatingCrossOrigin(request);
    if (crossOriginResponse) return crossOriginResponse;

    const { session, domainApi, firebaseSessionCookie } =
      await requireFirebaseSession();
    const rateLimited = await rejectRateLimitedMutation(request, {
      scope: "user:default-role",
      actorId: String(session.user.id),
      limit: 30,
    });
    if (rateLimited) return rateLimited;

    const body = (await request.json().catch(() => null)) as {
      opensFirst?: unknown;
    } | null;
    const roleId = body?.opensFirst;
    if (roleId !== null && (typeof roleId !== "string" || !ROLE_ID.test(roleId))) {
      return NextResponse.json({ error: "Choose a role" }, { status: 400 });
    }
    await domainApi.request({
      path: "/v1/profile/default-role",
      method: "PUT",
      firebaseSessionCookie,
      body: { roleId },
    });
    return NextResponse.json({ data: { opensFirst: roleId } });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't save your choice");
  }
}
