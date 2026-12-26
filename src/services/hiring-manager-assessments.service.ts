import "server-only";

import { cache } from "react";

import {
  ASSESSMENT_CATALOGUE_DEFAULTS,
  formatEstimatedCompletion,
} from "@/lib/assessment-catalog-defaults";
import { getAssessmentLibraryPreview } from "@/lib/assessment-library-previews";
import { isAssessmentEntitledForClient } from "@/lib/client/entitlements";
import { createFirebaseBillingApi } from "@/lib/firebase-billing-api";
import {
  assessmentEntitlementTier,
  getAssessmentPlatformEntry,
} from "@/lib/assessment-platform-registry";
import { isKnownAssessmentSlug } from "@/lib/assessment-slug";
import { requireFirebaseSession } from "@/lib/auth/firebase-bff-session";
import { createFirebaseRecruitmentApi } from "@/lib/firebase-recruitment-api";

export type AssessmentVersionOption = {
  version: string;
  releaseId?: string;
  title: string;
  description: string | null;
  previewSamples?: string[];
  audioPreview?: {
    label: string;
    src: string;
    startSeconds: number;
    durationSeconds: number;
  } | null;
};

export type HiringManagerAssessment = {
  id: string;
  documentId?: string;
  slug: string;
  title: string;
  summary: string;
  duration: string;
  durationSeconds: number | null;
  skills: string[];
  whyItMatters: string;
  videoLabel: string;
  iconKey: "call-simulation" | "default";
  configType: string;
  isActive: boolean;
  passingScore: number | null;
  maxAttempts: number | null;
  entitlementTier: "core" | "premium" | string;
  availableVersions: AssessmentVersionOption[];
  /** Default / active release document id for stack writes. */
  activeReleaseId?: string;
};

const catalogueMeta: Record<
  string,
  {
    iconKey: HiringManagerAssessment["iconKey"];
    skills: string[];
    fallbackSummary: string;
    whyItMatters: string;
    videoLabel: string;
    configType: string;
  }
> = {
  "call-simulation": {
    iconKey: "call-simulation",
    skills: ["Listening", "Information capture", "Composure"],
    fallbackSummary:
      "Candidates listen to simulated calls and record what they hear.",
    whyItMatters:
      "Shows if candidates can listen, prioritise and record the important details under pressure.",
    videoLabel: "Call simulation preview",
    configType: "assessment-config.call-simulation",
  },
  "situational-judgement": {
    iconKey: "default",
    skills: ["Judgement", "Communication", "Composure"],
    fallbackSummary:
      "Choose the most and least effective response to workplace situations under time pressure.",
    whyItMatters:
      "Shows how candidates balance empathy, structure and risk when a caller is distressed or details are missing.",
    videoLabel: "Situational judgement preview",
    configType: "assessment-config.situational-judgement",
  },
  prioritisation: {
    iconKey: "default",
    skills: ["Risk awareness", "Urgency", "Decision support"],
    fallbackSummary:
      "Rank incidents by urgency, seriousness, vulnerability, immediacy and possible risk.",
    whyItMatters:
      "Shows if candidates can work through a busy queue without missing the most harmful incidents.",
    videoLabel: "Prioritisation judgement preview",
    configType: "assessment-config.prioritisation",
  },
  typing: {
    iconKey: "default",
    skills: ["Speed", "Accuracy", "Stability"],
    fallbackSummary:
      "Candidates type timed passages. This measures speed, accuracy and stability.",
    whyItMatters:
      "Shows if candidates can type a caller's details clearly during a call.",
    videoLabel: "Typing preview",
    configType: "assessment-config.typing",
  },
};

const fallbackMeta = {
  iconKey: "default" as const,
  skills: ["Evidence", "Role fit", "Decision support"],
  fallbackSummary: "An assessment from CTRL.",
  whyItMatters:
    "Helps hiring teams compare candidates in the same way.",
  videoLabel: "Assessment information",
  configType: "assessment-config.unknown",
};

export type GetHiringManagerAssessmentsOptions = {
  /** Library browse and campaign builder both need available release versions. */
  includeVersions?: boolean;
};

function mapCatalogueItem(
  item: {
    definitionId: string;
    releaseId: string;
    releaseVersion?: string | null;
    slug: string;
    title: string;
    entitlementTier?: "core" | "premium" | string | null;
    availableReleases?: ReadonlyArray<{
      releaseId: string;
      releaseVersion: string;
      status: "active" | "retired";
    }>;
  },
  includeVersions: boolean,
): HiringManagerAssessment {
  const meta = catalogueMeta[item.slug] ?? fallbackMeta;
  const knownSlug = isKnownAssessmentSlug(item.slug) ? item.slug : null;
  const defaults = knownSlug ? ASSESSMENT_CATALOGUE_DEFAULTS[knownSlug] : null;
  const platform = getAssessmentPlatformEntry(item.slug);

  const availableVersions: AssessmentVersionOption[] = includeVersions
    ? (item.availableReleases?.length
        ? item.availableReleases
        : [
            {
              releaseId: item.releaseId,
              releaseVersion: item.releaseVersion ?? "0.0.0",
              status: "active" as const,
            },
          ]
      ).map((release) => {
        const preview = getAssessmentLibraryPreview(
          item.slug,
          release.releaseVersion,
        );
        return {
          version: release.releaseVersion,
          releaseId: release.releaseId,
          title: releaseLabel(item.slug, release.releaseVersion),
          description:
            releaseDescription(item.slug, release.releaseVersion) ??
            preview?.overview ??
            null,
          previewSamples: preview?.samples ? [...preview.samples] : undefined,
          audioPreview: preview?.audioPreview ?? null,
        };
      })
    : [];

  return {
    id: item.definitionId,
    documentId: item.definitionId,
    slug: item.slug,
    title: platform?.title ?? item.title,
    summary: platform?.description ?? meta.fallbackSummary,
    duration: knownSlug
      ? formatEstimatedCompletion(knownSlug)
      : "Version in use",
    durationSeconds: defaults?.timeLimitSeconds ?? null,
    skills: meta.skills,
    whyItMatters: meta.whyItMatters,
    videoLabel: meta.videoLabel,
    iconKey: meta.iconKey,
    configType: meta.configType,
    isActive: true,
    passingScore: defaults?.passingScore ?? null,
    maxAttempts: null,
    entitlementTier:
      item.entitlementTier === "core" || item.entitlementTier === "premium"
        ? item.entitlementTier
        : assessmentEntitlementTier(item.slug),
    availableVersions,
    activeReleaseId: item.releaseId,
  };
}

function releaseLabel(slug: string, version: string): string {
  if (slug === "call-simulation" && version === "2.0.0") {
    return `v${version}: one practice call and two assessed calls`;
  }
  return `v${version}`;
}

function releaseDescription(slug: string, version: string): string | null {
  if (slug === "call-simulation" && version === "2.0.0") {
    return "One practice call and two assessed calls. Candidates record each call in a six-section incident log, then have one minute to check it.";
  }
  return null;
}

const loadHiringManagerAssessmentsWithVersions = cache(
  async (
    includeVersions: boolean,
  ): Promise<{
    assessments: HiringManagerAssessment[];
    error: string | null;
  }> => {
    try {
      const auth = await requireFirebaseSession("hiring_manager", "admin");
      const recruitment = createFirebaseRecruitmentApi(
        auth.domainApi,
        auth.firebaseSessionCookie,
      );
      const catalogue = await recruitment.listAssessmentCatalogue();
      const organizationId =
        typeof auth.session.user.organization === "string"
          ? auth.session.user.organization
          : null;
      const entitlements = organizationId
        ? await createFirebaseBillingApi(
            auth.domainApi,
            auth.firebaseSessionCookie,
          )
            .getEntitlements(organizationId)
            .catch(() => null)
        : null;
      const entitledFeatures = {
        additionalAssessmentSlugs: [
          ...(entitlements?.features.additionalAssessmentSlugs ?? []),
        ],
      };
      const assessments = catalogue
        .map((item) => mapCatalogueItem(item, includeVersions))
        .filter((item) =>
          isAssessmentEntitledForClient(item, entitledFeatures),
        );

      if (assessments.length > 0) {
        return { assessments, error: null };
      }

      return {
        assessments: [],
        error:
          "There are no assessments to choose from yet.",
      };
    } catch (error) {
      console.error(
        "[getHiringManagerAssessments] Failed to load Firebase catalogue",
        error,
      );
      return {
        assessments: [],
        error:
          "We couldn't load the assessment library. Refresh the page or sign in again.",
      };
    }
  },
);

export async function getHiringManagerAssessments(
  options: GetHiringManagerAssessmentsOptions = {},
): Promise<{
  assessments: HiringManagerAssessment[];
  error: string | null;
}> {
  return loadHiringManagerAssessmentsWithVersions(
    options.includeVersions === true,
  );
}
