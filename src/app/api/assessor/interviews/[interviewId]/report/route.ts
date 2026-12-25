import { NextResponse, type NextRequest } from "next/server";

import { assessmentReportRowSchema } from "@/lib/assessment-report-contract";
import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import type { FirebaseCampaignWorkspace } from "@/lib/firebase-recruitment-api";
import { buildAssignmentAssessmentReport } from "@/lib/hiring-manager/assignment-assessment-report";
import type { FirebaseAssignmentAssessmentReport } from "@/lib/hm-assessment-progress";

/**
 * The assessment report of the candidate being interviewed, with the same
 * scores and weights the hiring manager sees. The backend only gives it to
 * people conducting that interview.
 */
export async function GET(_request: NextRequest, context: { params: Promise<{ interviewId: string }> }) {
  try {
    const { domainApi, firebaseSessionCookie } = await requireFirebaseSession("assessor");
    const { interviewId } = await context.params;
    const { assessmentStack, campaignUpdatedAt, assessments } = await domainApi.request<{
      assessmentStack: FirebaseCampaignWorkspace["assessmentStack"];
      campaignUpdatedAt: string;
      assessments: unknown[];
    }>({
      path: `/v1/assessor/interviews/${encodeURIComponent(interviewId)}/report`,
      firebaseSessionCookie,
    });
    const report = buildAssignmentAssessmentReport({
      assessmentStack,
      resolvedAt: campaignUpdatedAt,
      assessmentReports: assessments.map((row) => assessmentReportRowSchema.parse(row) as FirebaseAssignmentAssessmentReport),
    });
    return NextResponse.json({ data: report }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleBffRouteError(error, "The candidate's report could not be loaded");
  }
}
