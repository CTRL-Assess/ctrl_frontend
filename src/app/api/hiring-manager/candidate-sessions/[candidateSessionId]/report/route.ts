import { assessmentReportRowSchema } from "@/lib/assessment-report-contract";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { requireFirebaseRecruitmentSession } from "@/lib/firebase-recruitment-bff";
import type { FirebaseAssignmentAssessmentReport } from "@/lib/hm-assessment-progress";
import { buildAssignmentAssessmentReport } from "@/lib/hiring-manager/assignment-assessment-report";
import { rejectRateLimitedPortalRead } from "@/lib/security/api-rate-limit";
import { dataFrom } from "@/lib/interviews/bff";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";
import type { ManagerInterview } from "@/types/interview.types";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ candidateSessionId: string }> },
) {
  try {
    const { context: actorContext, domainApi, firebaseSessionCookie, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    const { candidateSessionId } = await context.params;

    if (actorContext.organizationId) {
      const rateLimited = await rejectRateLimitedPortalRead(request, {
        scope: "hm-candidate-report",
        actorId: actorContext.firebaseUid,
        organizationId: actorContext.organizationId,
      });
      if (rateLimited) return rateLimited;
    }

    const report = await (async () => {
        // Only the campaign has to wait for the candidate, so ask for the rest at the same time.
        const assignment = recruitment.getAssignment(candidateSessionId);
        const [detail, workspace, assessmentReports, interviews] = await Promise.all([
          assignment,
          assignment.then((found) => recruitment.getCampaign(found.assignment.campaignId)),
          domainApi.request<FirebaseAssignmentAssessmentReport[]>({
            path: `/v1/assessment-runtime/assignments/${encodeURIComponent(candidateSessionId)}/report`,
            firebaseSessionCookie,
          }),
          domainApi.request<ManagerInterview[] | null>({
            path: `/v1/assignments/${encodeURIComponent(candidateSessionId)}/interviews`,
            firebaseSessionCookie,
          }),
        ]);
        const { results, compositeScore, assessmentStack, resolvedStackSummary } =
          buildAssignmentAssessmentReport({ assessmentStack: workspace.assessmentStack, resolvedAt: workspace.campaign.updatedAt, assessmentReports: assessmentReports.map(row => assessmentReportRowSchema.parse(row) as FirebaseAssignmentAssessmentReport) });

        const assessmentSession = detail.assignment.sessionId
          ? workspace.sessions.find(
              (session) => session.id === detail.assignment.sessionId,
            ) ?? null
          : null;
        // Newest first. Clients used to decide too, in the same list.
        const latestDecision = detail.decisions.find(
          ({ decisionStage }) => !decisionStage || decisionStage === "hm_screening",
        );
        const candidateReport: HiringManagerCandidateReport = {
          sessionId: detail.assignment.id,
          candidate: {
            documentId: detail.assignment.candidateUserId,
            name: detail.assignment.candidateDisplayName?.trim() || detail.assignment.inviteEmail,
            email: detail.assignment.inviteEmail,
          },
          campaign: {
            documentId: workspace.campaign.id,
            name: workspace.campaign.title,
            role: workspace.campaign.jobRole,
            assessmentSettings: null,
            resolvedStackSummary,
            assessmentStack,
          },
          assessmentSession: assessmentSession
            ? {
                documentId: assessmentSession.id,
                name: assessmentSession.name,
                startsAt: assessmentSession.startsAt,
              }
            : null,
          results,
          compositeScore,
          hmDecision:
            latestDecision?.decision === "reject"
              ? "rejected"
              : latestDecision?.decision === "progress"
                ? "approved"
                : "pending",
          hmDecisionAt: latestDecision?.createdAt ?? null,
          // Filled in for them when they didn't write one.
          hmDecisionNote: latestDecision?.rationale.startsWith(
            "Hiring manager decision: ",
          )
            ? null
            : (latestDecision?.rationale ?? null),
          sharedCandidateDocumentId:
            detail.assignment.visibility === "released"
              ? detail.assignment.id
              : null,
          hiring: detail.hiring,
          hasRecruitment: detail.hasRecruitment,
          interviews: dataFrom(interviews),
        };
        return candidateReport;
      })();

    return NextResponse.json(
      { data: report },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load the candidate's report");
  }
}
