import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireClientArea } from "@/lib/client/require-area";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import { buildAssignmentAssessmentReport } from "@/lib/hiring-manager/assignment-assessment-report";
import type { FirebaseAssignmentAssessmentReport } from "@/lib/hm-assessment-progress";
import { resolvePortalOrgGenerationFromDomain } from "@/lib/portal-cache-invalidation";
import {
  PORTAL_USER_SCOPED_TTL_MS,
  portalClientSharedCandidateReportCacheKeyWithGeneration,
} from "@/lib/portal-cache-keys";
import { portalServerCacheGetOrSet } from "@/lib/portal-server-cache";
import { rejectRateLimitedPortalRead } from "@/lib/security/api-rate-limit";

/**
 * Assessment evidence for a candidate a hiring manager has released to the
 * client. The backend enforces the release gate, and that this person was given
 * reports as well as final candidates.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const {
      cacheOwner,
      context: actorContext,
      domainApi,
      firebaseSessionCookie,
      recruitment,
    } = await requireFirebaseRecruitmentSession("client");
    // Named `id` to match the sibling routes under this segment: Next.js
    // requires one slug name per dynamic path position, and five other routes
    // here already use `[id]`.
    const { id: assignmentId } = await context.params;

    requireClientArea(actorContext, "reports");
    if (!actorContext.organizationId) {
      return NextResponse.json(
        { error: "You need to belong to an organisation to do this" },
        { status: 403 },
      );
    }

    const rateLimited = await rejectRateLimitedPortalRead(request, {
      scope: "client-shared-candidate-report",
      actorId: actorContext.firebaseUid,
      organizationId: actorContext.organizationId,
    });
    if (rateLimited) return rateLimited;

    const generation = await resolvePortalOrgGenerationFromDomain({
      organizationId: actorContext.organizationId,
      domainApi,
      firebaseSessionCookie,
    });

    const report = await portalServerCacheGetOrSet(
      portalClientSharedCandidateReportCacheKeyWithGeneration(
        cacheOwner,
        assignmentId,
        generation,
      ),
      PORTAL_USER_SCOPED_TTL_MS,
      async () => {
        const [{ assessmentStack = [] }, assessmentReports] = await Promise.all([
          recruitment.getAssignment(assignmentId),
          domainApi.request<FirebaseAssignmentAssessmentReport[]>({
            path: `/v1/assessment-runtime/assignments/${encodeURIComponent(assignmentId)}/report`,
            firebaseSessionCookie,
          }),
        ]);
        return buildAssignmentAssessmentReport({ assessmentStack, assessmentReports });
      },
    );

    return NextResponse.json(
      { data: report },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleBffRouteError(
      error,
      "We couldn't load the candidate's report",
    );
  }
}
