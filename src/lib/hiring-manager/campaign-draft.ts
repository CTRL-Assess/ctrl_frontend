import { preferredAssessmentReleaseVersion } from "@/lib/assessment-platform-registry";
import { assessmentName } from "@/lib/hiring-manager/assessment-matching";
import { ctrlPassMark } from "@/lib/hiring-manager/pass-marks";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";
import type { HiringManagerCampaignDetail } from "@/types/hiring-manager.types";

export type DeliveryMode = "in_person" | "remote" | "hybrid";

/** A campaign while it's being written or changed. */
export type CampaignDraft = {
  campaignName: string;
  roleTitle: string;
  location: string;
  deliveryMode: DeliveryMode;
  candidateVolume: string;
  startDate: string;
  endDate: string;
  assessmentSlugs: string[];
  assessmentWeights: Record<string, number>;
  assessmentVersions: Record<string, string>;
  /** NaN while the field is empty. */
  passMarks: Record<string, number>;
};

export const emptyDraft: CampaignDraft = {
  campaignName: "",
  roleTitle: "",
  location: "",
  deliveryMode: "in_person",
  candidateVolume: "100",
  startDate: "",
  endDate: "",
  assessmentSlugs: [],
  assessmentWeights: {},
  assessmentVersions: {},
  passMarks: {},
};

export function getVersionOptions(assessment: HiringManagerAssessment) {
  if (assessment.availableVersions.length > 0) return assessment.availableVersions;
  const preferred = preferredAssessmentReleaseVersion(assessment.slug);
  return [{ version: preferred, title: `v${preferred}`, description: null as string | null }];
}

export function defaultVersionFor(assessment: HiringManagerAssessment): string {
  const options = getVersionOptions(assessment);
  const preferred = preferredAssessmentReleaseVersion(assessment.slug);
  return options.find(({ version }) => version === preferred)?.version ?? options[0]?.version ?? preferred;
}

const DELIVERY: Partial<Record<HiringManagerCampaignDetail["deliveryMode"], DeliveryMode>> = { Remote: "remote", Hybrid: "hybrid" };

/** The date the browser's own date field shows for a saved time. */
function toDateField(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** A saved campaign, as the form shows it. */
export function draftFrom(campaign: HiringManagerCampaignDetail, assessments: HiringManagerAssessment[]): CampaignDraft {
  const slugs = campaign.linkedAssessmentSlugs;
  const weights = campaign.resolvedStackSummary?.assessments ?? [];
  const share = Math.floor(100 / slugs.length);
  const extra = 100 - share * slugs.length;
  const each = <T,>(value: (slug: string, index: number) => T) => Object.fromEntries(slugs.map((slug, index) => [slug, value(slug, index)]));
  return {
    campaignName: campaign.name,
    roleTitle: campaign.role,
    location: campaign.site ?? "",
    deliveryMode: DELIVERY[campaign.deliveryMode] ?? "in_person",
    candidateVolume: String(campaign.expectedCandidates ?? 1),
    startDate: toDateField(campaign.startsOn),
    endDate: toDateField(campaign.endsOn),
    assessmentSlugs: slugs,
    // Campaigns from before weights were saved score every assessment equally.
    assessmentWeights: each((slug, index) => weights.find((item) => item.slug === slug)?.weight ?? share + (index < extra ? 1 : 0)),
    assessmentVersions: each((slug) =>
      assessments
        .find((assessment) => assessment.slug === slug)
        ?.availableVersions.find(({ releaseId }) => releaseId === campaign.assessmentReleaseIds?.[slug])?.version
        ?? preferredAssessmentReleaseVersion(slug)),
    passMarks: each((slug) => campaign.assessmentPassMarks?.[slug] ?? ctrlPassMark(slug)),
  };
}

/** What a new campaign takes from an earlier one, and anything that couldn't come. */
export function copyInto(draft: CampaignDraft, campaign: HiringManagerCampaignDetail, assessments: HiringManagerAssessment[]) {
  const from = draftFrom(campaign, assessments);
  const missing: string[] = [];
  const slugs = from.assessmentSlugs.filter((slug) => {
    const assessment = assessments.find((one) => one.slug === slug);
    if (!assessment) {
      missing.push(`You can't use ${assessmentName(slug)} at the moment, so it's been left out. Check the weights.`);
      return false;
    }
    const release = campaign.assessmentReleaseIds?.[slug];
    if (release && !assessment.availableVersions.some(({ releaseId }) => releaseId === release)) {
      from.assessmentVersions[slug] = defaultVersionFor(assessment);
      missing.push(`The version of ${assessmentName(slug)} it used is no longer available, so this uses the current one.`);
    }
    return true;
  });
  const only = <T,>(values: Record<string, T>) => Object.fromEntries(slugs.map((slug) => [slug, values[slug]!]));
  return {
    missing,
    draft: {
      ...draft,
      roleTitle: from.roleTitle,
      location: from.location,
      deliveryMode: from.deliveryMode,
      assessmentSlugs: slugs,
      assessmentWeights: only(from.assessmentWeights),
      assessmentVersions: only(from.assessmentVersions),
      passMarks: only(from.passMarks),
    } satisfies CampaignDraft,
  };
}
