import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/next-auth-options";
import { applyRateLimit, extractClientIp } from "@/lib/security/api-rate-limit";
import {
  recruitmentIdempotencyKey,
} from "@/lib/firebase-recruitment-api";
import {
  requireFirebaseRecruitmentSession,
  toHiringManagerCampaign,
} from "@/lib/firebase-recruitment-bff";
import { readAssessmentThreshold, readAssessmentWeight } from "@/lib/hiring-manager/campaign-assessment-settings";
import {
  readAssessmentSettingVersion,
  resolveCatalogueReleaseId,
} from "@/lib/hiring-manager/resolve-assessment-release";

function validateCreatePayload(
  body: unknown
): { valid: true; data: HiringManagerCampaignCreateInput } | { valid: false; error: string } {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Request body must be an object" };
  }

  const data = body as Partial<HiringManagerCampaignCreateInput>;
  if (!data.name?.trim()) return { valid: false, error: "Enter a campaign name" };
  if (!data.jobRole?.trim()) return { valid: false, error: "Enter a role title" };
  if (!data.startDate) return { valid: false, error: "Choose a start date" };
  // End date is optional. When one is given it must be a real date after the
  // start; otherwise the campaign runs until it is closed manually.
  if (data.endDate) {
    const start = new Date(data.startDate).getTime();
    const end = new Date(data.endDate).getTime();
    if (Number.isNaN(end)) {
      return { valid: false, error: "Enter a valid end date" };
    }
    if (!Number.isNaN(start) && end <= start) {
      return { valid: false, error: "The end date must be after the start date" };
    }
  }
  if (!["in_person", "remote", "hybrid"].includes(data.assessmentMode ?? "")) {
    return { valid: false, error: "Choose how the campaign is delivered" };
  }
  // ck_campaigns_in_person_location: on-site delivery needs a venue.
  if (
    (data.assessmentMode === "in_person" || data.assessmentMode === "hybrid") &&
    !String(data.location ?? "").trim()
  ) {
    return {
      valid: false,
      error: "Enter a site or location for in-person and hybrid campaigns",
    };
  }
  if (
    typeof data.vacancyCount !== "number" ||
    !Number.isInteger(data.vacancyCount) ||
    data.vacancyCount < 1
  ) {
    return { valid: false, error: "Expect at least 1 candidate" };
  }
  if (!Array.isArray(data.assessmentDocumentIds)) {
    return { valid: false, error: "Assessments must be a list" };
  }
  if (data.assessmentDocumentIds.length === 0) {
    // A draft can be saved before its assessments are chosen.
    return data.goLive
      ? { valid: false, error: "Choose at least one assessment" }
      : { valid: true, data: data as HiringManagerCampaignCreateInput };
  }
  if (
    data.assessmentSettings !== undefined &&
    (typeof data.assessmentSettings !== "object" || data.assessmentSettings === null)
  ) {
    return { valid: false, error: "Assessment settings must be an object" };
  }
  const assessmentSettings = data.assessmentSettings as
    | { weights?: Record<string, unknown> }
    | undefined;
  const weights = assessmentSettings?.weights;
  if (!weights || typeof weights !== "object" || Array.isArray(weights)) {
    return { valid: false, error: "Give each assessment a weight" };
  }
  const weightValues = Object.values(weights);
  if (weightValues.length !== data.assessmentDocumentIds.length) {
    return {
      valid: false,
      error: "Give every assessment you chose a weight",
    };
  }
  const weightTotal = weightValues.reduce<number>((total, value) => {
    const numericValue = typeof value === "number" ? value : Number(value);
    return total + (Number.isFinite(numericValue) ? numericValue : Number.NaN);
  }, 0);
  if (!Number.isFinite(weightTotal) || weightTotal !== 100) {
    return {
      valid: false,
      error:
        "The assessment weights must add up to 100%. Change them before you create the campaign.",
    };
  }
  try {
    // Before anything is saved, so a wrong one doesn't leave half a campaign.
    for (const slug of Object.keys(weights)) readAssessmentThreshold(assessmentSettings, slug);
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : "Check the pass marks" };
  }

  return { valid: true, data: data as HiringManagerCampaignCreateInput };
}

async function enforceRateLimit(request: NextRequest, action: "get" | "post") {
  const session = await getServerSession(authOptions);
  const keyUser = session?.user?.id ?? "anonymous";
  const limiter = await applyRateLimit({
    key: `hm-campaigns:${action}:${keyUser}:${extractClientIp(request)}`,
    limit: action === "get" ? 30 : 8,
    windowMs: 60_000,
  });

  if (limiter.allowed) return null;

  return NextResponse.json(
    { error: "Too many requests. Try again shortly." },
    {
      status: 429,
      headers: {
        "retry-after": String(limiter.retryAfterSeconds),
      },
    }
  );
}

import { handleBffRouteError } from "@/lib/auth/bff-session";
import { rejectMutatingCrossOrigin } from "@/lib/security/bff-mutation-guard";

type HiringManagerCampaignCreateInput = {
  name: string;
  jobRole: string;
  campaignType?: string;
  startDate: string;
  endDate?: string | null;
  isOngoing?: boolean;
  vacancyCount: number;
  location?: string;
  assessmentMode: "in_person" | "remote" | "hybrid";
  bypassEmailConfirmation?: boolean;
  assessmentDocumentIds: string[];
  assessmentSettings?: Record<string, unknown>;
  /** False or missing saves a draft. */
  goLive?: boolean;
};
export async function GET(request: NextRequest) {
  try {
    const { context, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    if (!context.organizationId) {
      return NextResponse.json({ error: "You need to belong to an organisation to do this" }, { status: 403 });
    }

    const limited = await enforceRateLimit(request, "get");
    if (limited) return limited;

    const result = await recruitment.listCampaigns(context.organizationId);
    return NextResponse.json({
      data: result.items
        .filter((campaign) => campaign.status !== "closed")
        .map((campaign) => toHiringManagerCampaign(campaign)),
    });
  } catch (error) {
    return handleBffRouteError(error, "We couldn't load your campaigns");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { context, recruitment } =
      await requireFirebaseRecruitmentSession("hiring_manager");
    if (!context.organizationId || !context.seatId) {
      return NextResponse.json(
        { error: "You need an active seat to do this" },
        { status: 403 },
      );
    }

  const crossOriginResponse = rejectMutatingCrossOrigin(request);
  if (crossOriginResponse) return crossOriginResponse;

    const limited = await enforceRateLimit(request, "post");
    if (limited) return limited;

    const body = await request.json();
    const validation = validateCreatePayload(body);

    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { goLive, ...payload } = validation.data;
    const operationKey = recruitmentIdempotencyKey(
      "campaign:create",
      context.userId,
      payload,
    );
    const campaignEndDate =
      payload.isOngoing || !payload.endDate
        ? null
        : new Date(payload.endDate).toISOString();
    const result = await recruitment.createCampaign({
      organizationId: context.organizationId,
      ownerSeatId: context.seatId,
      title: payload.name.trim(),
      description: "",
      jobRole: payload.jobRole.trim(),
      campaignType: payload.campaignType || "standard",
      assessmentMode: payload.assessmentMode,
      startDate: new Date(payload.startDate).toISOString(),
      endDate: campaignEndDate,
      // Optional by design: with no end date the campaign is ongoing and gets
      // closed manually once every session under it has completed.
      isOngoing: campaignEndDate === null,
      vacancyCount: payload.vacancyCount,
      location: payload.location?.trim() || null,
      idempotencyKey: operationKey,
    });

    const catalogue =
      payload.assessmentDocumentIds.length > 0
        ? await recruitment.listAssessmentCatalogue()
        : [];
    const assessments = payload.assessmentDocumentIds.map((selectedId) => {
      const item = catalogue.find(
        (candidate) =>
          candidate.releaseId === selectedId ||
          candidate.definitionId === selectedId ||
          candidate.slug === selectedId,
      );
      if (!item) {
        throw new Error(`Assessment "${selectedId}" is not an active assessment release`);
      }
      const selectedVersion = readAssessmentSettingVersion(
        payload.assessmentSettings as Record<string, unknown> | undefined,
        item.slug,
      );
      const releaseId = resolveCatalogueReleaseId({
        slug: item.slug,
        selectedVersion,
        fallbackReleaseId: item.releaseId,
        availableReleases: item.availableReleases ?? [
          {
            releaseId: item.releaseId,
            releaseVersion: item.releaseVersion ?? "0.0.0",
            status: "active",
          },
        ],
      });
      return {
        definitionId: item.definitionId,
        releaseId,
        durationMinutes: null,
        maxAttempts: 1,
        weight: readAssessmentWeight(
          payload.assessmentSettings,
          item.slug,
          selectedId,
        ),
        threshold: readAssessmentThreshold(payload.assessmentSettings, item.slug),
      };
    });
    // Create stores the campaign at version 1. The stack write is optimistic
    // and rejects any other version, so a hardcoded 0 always conflicts.
    const createdVersion =
      typeof result.version === "number"
        ? result.version
        : (await recruitment.getCampaign(result.campaignId)).campaign.version;
    if (assessments.length > 0) {
      const { version } = await recruitment.replaceAssessmentStack(result.campaignId, {
        expectedVersion: createdVersion,
        assessments,
        idempotencyKey: recruitmentIdempotencyKey(
          "campaign:assessment-stack",
          context.userId,
          { campaignId: result.campaignId, assessments },
        ),
      });
      if (goLive) {
        // The campaign is saved by now, so a refusal leaves a draft the hiring
        // manager can put live later. Its status tells the page which it is.
        await recruitment
          .goLive(result.campaignId, {
            expectedVersion: version,
            idempotencyKey: recruitmentIdempotencyKey(
              "campaign:go-live",
              context.userId,
              { campaignId: result.campaignId, version },
            ),
          })
          .catch((error: unknown) =>
            console.error("[POST /campaigns] Saved but could not go live", error),
          );
      }
    }
    const workspace = await recruitment.getCampaign(result.campaignId);
    return NextResponse.json(
      { data: { campaign: toHiringManagerCampaign(workspace.campaign, workspace) } },
      { status: result.alreadyCreated ? 200 : 201 },
    );
  } catch (error) {
    return handleBffRouteError(error, "We couldn't create the campaign");
  }
}
