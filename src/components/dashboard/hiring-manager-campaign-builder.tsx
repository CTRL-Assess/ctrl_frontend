"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  Unlock,
  Radio,
  Save,
  Timer,
} from "lucide-react";
import { getAssessmentCatalogueIcon } from "@/assessments/plugins/display";
import { getAssessmentPlatformEntry, preferredAssessmentReleaseVersion } from "@/lib/assessment-platform-registry";
import { isPremiumCatalogueTier } from "@/lib/client/entitlements";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";
import {
  HiringManagerPortalClientService,
  type HiringManagerCampaignListItem,
} from "@/services/hiring-manager-portal-client.service";
import type { CampaignDetailsInput } from "@/lib/hiring-manager/campaign-details";
import { isLiveCampaign } from "@/lib/hiring-manager/campaign-status";
import {
  portalAlertErrorClass,
  portalAlertInfoClass,
  portalBadgeClass,
  portalEmptyPanelClass,
  portalHeroPanelClass,
  portalIconWrapClass,
  portalInputClass,
  portalLabelClass,
  portalPanelNestedClass,
  portalPrimaryButtonClass,
  portalSelectableCardClass,
  portalSelectableCardGroupClass,
  portalSelectableCardSelectedClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import { PortalRequirementList } from "@/components/dashboard/portal/portal-ui";
import { PortalStepper } from "@/components/dashboard/portal/portal-navigation-ui";
import { cn } from "@/lib/utils";
import { OptionalDateField } from "@/components/dashboard/portal/optional-datetime-fields";

interface CampaignBuilderProps {
  assessments: HiringManagerAssessment[];
  allowRemoteDelivery?: boolean;
  allowHybridDelivery?: boolean;
  /** The campaign being changed. Without it, the form creates a new one. */
  editing?: {
    campaignId: string;
    draft: CampaignDraft;
    /** Delivery can only change while the campaign is a draft. */
    deliveryLocked: boolean;
    /** Someone has started, so assessments and weights can't change. */
    assessmentsLocked: boolean;
  };
}

type CreateCampaignResponse = {
  data?: {
    campaign?: HiringManagerCampaignListItem;
  };
  error?: string;
};

type DeliveryMode = "in_person" | "remote" | "hybrid";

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
  assessmentThresholds: Record<string, number>;
  typingDifficulty: "Base" | "Intermediate" | "Extreme";
  prioritisationScoringMode: "Basic" | "Advanced";
};

const emptyDraft: CampaignDraft = {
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
  assessmentThresholds: {},
  typingDifficulty: "Base",
  prioritisationScoringMode: "Basic",
};

const DELIVERY_MODES: readonly {
  id: DeliveryMode;
  label: string;
  description: string;
}[] = [
  {
    id: "in_person",
    label: "In-person",
    description: "Candidates attend a site and start with a session access code.",
  },
  {
    id: "remote",
    label: "Remote",
    description: "Candidates join from anywhere using an emailed invite.",
  },
  {
    id: "hybrid",
    label: "Hybrid",
    description: "Run on-site and remote sessions under one campaign.",
  },
];

const saveButtonClass = "h-11 w-full disabled:cursor-not-allowed disabled:opacity-50";

const CANDIDATE_VOLUME_PRESETS = [25, 50, 100, 250];

/**
 * On-site candidates are identity-checked in the room and start from a session
 * code, so email confirmation is skipped for in-person campaigns. Anything that
 * can be delivered remotely keeps verification on.
 */
function bypassesEmailConfirmation(deliveryMode: DeliveryMode) {
  return deliveryMode === "in_person";
}

function includesOnSiteDelivery(deliveryMode: DeliveryMode) {
  return deliveryMode !== "remote";
}

function getVersionOptions(assessment: HiringManagerAssessment) {
  if (assessment.availableVersions.length > 0) {
    return assessment.availableVersions;
  }
  const preferred = preferredAssessmentReleaseVersion(assessment.slug);
  return [
    {
      version: preferred,
      title: `v${preferred}`,
      description: null as string | null,
    },
  ];
}

function defaultVersionFor(assessment: HiringManagerAssessment): string {
  const options = getVersionOptions(assessment);
  const preferred = preferredAssessmentReleaseVersion(assessment.slug);
  const match = options.find((option) => option.version === preferred);
  if (match) return match.version;
  return options[0]?.version ?? preferred;
}

function removeRecordKey<T>(record: Record<string, T>, key: string) {
  const next = { ...record };
  delete next[key];
  return next;
}

function formatTotalDuration(seconds: number): string {
  if (!seconds) {
    return "Depends on the assessments";
  }

  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining ? `${hours} hr ${remaining} min` : `${hours} hr`;
}

function ReviewRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium text-foreground">
        {value}
      </dd>
    </div>
  );
}

function toDetails(draft: CampaignDraft): CampaignDetailsInput {
  return {
    name: draft.campaignName.trim(),
    jobRole: draft.roleTitle.trim(),
    startDate: new Date(`${draft.startDate}T09:00:00`).toISOString(),
    // The end date is the last day, so it runs to the end of it.
    endDate: draft.endDate ? new Date(`${draft.endDate}T23:59:00`).toISOString() : null,
    vacancyCount: Number.parseInt(draft.candidateVolume, 10),
    location: includesOnSiteDelivery(draft.deliveryMode) ? draft.location.trim() : null,
    assessmentMode: draft.deliveryMode,
  };
}

/** The details that differ, so saving leaves everything else alone. */
function changedDetails(from: CampaignDraft, to: CampaignDraft): Partial<CampaignDetailsInput> {
  const before = toDetails(from);
  return Object.fromEntries(
    Object.entries(toDetails(to)).filter(
      ([key, value]) => value !== before[key as keyof CampaignDetailsInput]
    )
  );
}

function assessmentsChanged(from: CampaignDraft, to: CampaignDraft): boolean {
  const summary = (draft: CampaignDraft) =>
    [...draft.assessmentSlugs]
      .sort()
      .map((slug) => `${slug}:${draft.assessmentWeights[slug]}:${draft.assessmentVersions[slug]}`)
      .join();
  return summary(from) !== summary(to);
}

function buildEqualWeights(slugs: string[]) {
  if (slugs.length === 0) return {};

  const baseWeight = Math.floor(100 / slugs.length);
  const remainder = 100 - baseWeight * slugs.length;

  return slugs.reduce<Record<string, number>>((weights, slug, index) => {
    weights[slug] = baseWeight + (index < remainder ? 1 : 0);
    return weights;
  }, {});
}

export function HiringManagerCampaignBuilder({
  assessments,
  allowRemoteDelivery = false,
  allowHybridDelivery = false,
  editing,
}: CampaignBuilderProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<CampaignDraft>(editing?.draft ?? emptyDraft);
  const [lockedSlugs, setLockedSlugs] = useState<string[]>([]);
  const [step, setStep] = useState<"details" | "stack">("details");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<"draft" | "live" | "changes" | null>(null);

  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 10);
  }, []);

  const selectedAssessments = useMemo(
    () =>
      assessments.filter((assessment) =>
        draft.assessmentSlugs.includes(assessment.slug)
      ),
    [assessments, draft.assessmentSlugs]
  );

  const totalDurationSeconds = selectedAssessments.reduce(
    (total, assessment) => total + (assessment.durationSeconds ?? 0),
    0
  );
  const assessmentWeightTotal = selectedAssessments.reduce(
    (total, assessment) => total + (draft.assessmentWeights[assessment.slug] ?? 0),
    0
  );

  const candidateVolume = Number.parseInt(draft.candidateVolume, 10);
  const hasValidCandidateVolume = Number.isInteger(candidateVolume) && candidateVolume >= 1;
  const hasLoadedAssessments =
    selectedAssessments.length > 0 &&
    selectedAssessments.every((assessment) => assessment.documentId);

  const detailRequirements = useMemo(
    () => [
      { id: "name", label: "Name the campaign", met: Boolean(draft.campaignName.trim()) },
      { id: "role", label: "Add the role title", met: Boolean(draft.roleTitle.trim()) },
      {
        id: "volume",
        label: "Set how many candidates you expect",
        met: hasValidCandidateVolume,
      },
      { id: "start", label: "Choose a planned start date", met: Boolean(draft.startDate.trim()) },
      // On-site assessments must have a venue: ck_campaigns_in_person_location
      // rejects a blank location for in_person and hybrid campaigns.
      ...(includesOnSiteDelivery(draft.deliveryMode)
        ? [
            {
              id: "location",
              label: "Add the site or location",
              met: Boolean(draft.location.trim()),
            },
          ]
        : []),
      ...(draft.endDate && draft.startDate && draft.endDate < draft.startDate
        ? [{ id: "end", label: "Choose an end date on or after the start date", met: false }]
        : []),
    ],
    [
      draft.campaignName,
      draft.deliveryMode,
      draft.endDate,
      draft.location,
      draft.roleTitle,
      draft.startDate,
      hasValidCandidateVolume
    ]
  );

  const stackRequirements = useMemo(
    () => [
      {
        id: "assessments",
        label: "Select at least one assessment",
        met: hasLoadedAssessments,
      },
      {
        id: "weights",
        label: "Balance the weighting to 100%",
        met: selectedAssessments.length > 0 && assessmentWeightTotal === 100,
      },
    ],
    [assessmentWeightTotal, hasLoadedAssessments, selectedAssessments.length]
  );

  const stackChanged = Boolean(editing && assessmentsChanged(editing.draft, draft));
  const requirements =
    editing && !stackChanged
      ? detailRequirements
      : [...detailRequirements, ...stackRequirements];
  const detailsComplete = detailRequirements.every((requirement) => requirement.met);
  const stackComplete = stackRequirements.every((requirement) => requirement.met);
  const isReady = requirements.every((requirement) => requirement.met);
  // Assessments can be chosen later, but any that are chosen must add up.
  const canSaveDraft =
    detailsComplete && (draft.assessmentSlugs.length === 0 || stackComplete);

  const updateDraft = <Key extends keyof CampaignDraft>(
    key: Key,
    value: CampaignDraft[Key]
  ) => {
    setDraft((current) => ({
      ...current,
      [key]: value,
    }));
    setErrorMessage(null);
  };

  const toggleLockSlug = (slug: string) => {
    setLockedSlugs((current) => {
      const exists = current.includes(slug);
      if (exists) {
        return current.filter((item) => item !== slug);
      }
      // Enforce at least one unlocked assessment to absorb changes
      const unlockedCount = draft.assessmentSlugs.length - current.length;
      if (unlockedCount <= 1) {
        return current;
      }
      return [...current, slug];
    });
  };

  const toggleAssessment = (slug: string) => {
    const assessment = assessments.find((entry) => entry.slug === slug);
    setDraft((current) => {
      const exists = current.assessmentSlugs.includes(slug);
      const assessmentSlugs = exists
        ? current.assessmentSlugs.filter((item) => item !== slug)
        : [...current.assessmentSlugs, slug];

      if (exists) {
        setLockedSlugs((locked) => locked.filter((item) => item !== slug));
      }

      return {
        ...current,
        assessmentSlugs,
        assessmentWeights: buildEqualWeights(assessmentSlugs),
        assessmentVersions: exists
          ? removeRecordKey(current.assessmentVersions, slug)
          : {
              ...current.assessmentVersions,
              [slug]: assessment
                ? defaultVersionFor(assessment)
                : preferredAssessmentReleaseVersion(slug),
            },
        assessmentThresholds: exists
          ? removeRecordKey(current.assessmentThresholds, slug)
          : { ...current.assessmentThresholds, [slug]: 70 },
      };
    });
    setErrorMessage(null);
  };

  const updateAssessmentWeight = (slug: string, value: string) => {
    const parsed = Number.parseInt(value, 10);
    const newWeightRaw = Number.isFinite(parsed) ? Math.max(0, Math.min(parsed, 100)) : 0;

    setDraft((current) => {
      const currentWeights = current.assessmentWeights;
      const slugs = current.assessmentSlugs;

      if (slugs.length <= 1) {
        return {
          ...current,
          assessmentWeights: slugs.reduce<Record<string, number>>((acc, s) => {
            acc[s] = 100;
            return acc;
          }, {}),
        };
      }

      // Calculate sum of other locked weights
      const otherLockedSlugs = lockedSlugs.filter((s) => s !== slug && slugs.includes(s));
      const sumLocked = otherLockedSlugs.reduce((sum, s) => sum + (currentWeights[s] ?? 0), 0);

      // Cap newWeight so it doesn't exceed 100 - sumLocked
      const newWeight = Math.min(newWeightRaw, 100 - sumLocked);

      // Other unlocked slugs that need to absorb the difference
      const otherUnlockedSlugs = slugs.filter((s) => s !== slug && !lockedSlugs.includes(s));

      if (otherUnlockedSlugs.length === 0) {
        return current;
      }

      const newWeights = { ...currentWeights };
      newWeights[slug] = newWeight;

      // Distribute the remaining weight: 100 - newWeight - sumLocked
      const remaining = 100 - newWeight - sumLocked;

      // Sum of current weights of other unlocked slugs
      const sumUnlocked = otherUnlockedSlugs.reduce((sum, s) => sum + (currentWeights[s] ?? 0), 0);

      if (sumUnlocked > 0) {
        otherUnlockedSlugs.forEach((s) => {
          newWeights[s] = Math.round(((currentWeights[s] ?? 0) / sumUnlocked) * remaining);
        });
      } else {
        otherUnlockedSlugs.forEach((s) => {
          newWeights[s] = Math.round(remaining / otherUnlockedSlugs.length);
        });
      }

      // Handle rounding error to ensure exact sum of 100
      const totalCalculated = slugs.reduce((sum, s) => sum + (newWeights[s] ?? 0), 0);
      const error = 100 - totalCalculated;
      if (error !== 0 && otherUnlockedSlugs.length > 0) {
        const targetSlug = otherUnlockedSlugs[0];
        newWeights[targetSlug] = Math.max(0, (newWeights[targetSlug] ?? 0) + error);
      }

      return {
        ...current,
        assessmentWeights: newWeights,
      };
    });
    setErrorMessage(null);
  };

  /** The chosen assessments, their releases and weights, as the API takes them. */
  const assessmentsBody = () => ({
    assessmentDocumentIds: selectedAssessments
      .map((assessment) => assessment.documentId)
      .filter(Boolean),
    assessmentSettings: {
      weights: Object.fromEntries(
        selectedAssessments.map(({ slug }) => [slug, draft.assessmentWeights[slug] ?? 0])
      ),
      ...Object.fromEntries(
        selectedAssessments.map((assessment) => [
          assessment.slug,
          {
            version:
              draft.assessmentVersions[assessment.slug] ?? defaultVersionFor(assessment),
            threshold: draft.assessmentThresholds[assessment.slug] ?? 70,
            ...(assessment.slug === "typing" ? { difficulty: draft.typingDifficulty } : {}),
            ...(assessment.slug === "prioritisation"
              ? { scoringMode: draft.prioritisationScoringMode }
              : {}),
          },
        ])
      ),
    },
  });

  const saveChanges = async (campaign: NonNullable<CampaignBuilderProps["editing"]>) => {
    const changes = changedDetails(campaign.draft, draft);
    if (Object.keys(changes).length > 0) {
      await HiringManagerPortalClientService.updateCampaign(campaign.campaignId, changes);
    }
    if (stackChanged) {
      const response = await fetch(
        `/api/hiring-manager/campaigns/${campaign.campaignId}/assessment-stack`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(assessmentsBody()),
        }
      );
      const body = (await response.json().catch(() => ({}))) as CreateCampaignResponse;
      if (!response.ok) {
        throw new Error(body.error || "The assessments could not be saved.");
      }
    }
    return `/hiring-manager-dashboard/campaigns/${campaign.campaignId}`;
  };

  const create = async (goLive: boolean) => {
    const response = await fetch("/api/hiring-manager/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...toDetails(draft),
        campaignType: "external",
        bypassEmailConfirmation: bypassesEmailConfirmation(draft.deliveryMode),
        ...assessmentsBody(),
        goLive,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as CreateCampaignResponse;
    if (!response.ok) {
      throw new Error(body.error || "Campaign could not be created.");
    }

    const campaign = body.data?.campaign;
    const campaignId = campaign?.documentId ?? campaign?.id;
    if (!campaign || !campaignId) {
      throw new Error("Campaign was created but its workspace could not be identified.");
    }
    return (
      `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignId)}` +
      (isLiveCampaign(campaign)
        ? "?tab=sessions&create=1"
        : goLive
          ? "?created=not-live"
          : "?created=draft")
    );
  };

  const save = async (action: "draft" | "live" | "changes") => {
    setErrorMessage(null);
    setSaving(action);
    try {
      const destination = editing
        ? await saveChanges(editing)
        : await create(action === "live");
      HiringManagerPortalClientService.invalidate();
      router.refresh();
      router.push(destination);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "The campaign could not be saved."
      );
    } finally {
      setSaving(null);
    }
  };

  const selectedDeliveryMode =
    DELIVERY_MODES.find((option) => option.id === draft.deliveryMode) ?? DELIVERY_MODES[0];

  const detailsPanel = (
    <div className="space-y-5">
      <Card className={portalHeroPanelClass}>
        <CardHeader className="border-b border-border p-5">
          <CardTitle className="text-base font-bold text-foreground">Campaign details</CardTitle>
          <p className="text-sm text-muted-foreground">
            Used in candidate invites and session planning.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 p-5 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="campaignName" className={portalLabelClass}>
              Campaign name
            </Label>
            <Input
              id="campaignName"
              name="campaignName"
              autoComplete="off"
              value={draft.campaignName}
              onChange={(event) => updateDraft("campaignName", event.target.value)}
              placeholder="e.g. Spring assessment intake"
              className={cn(portalInputClass, "h-10")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="roleTitle" className={portalLabelClass}>
              Role title
            </Label>
            <Input
              id="roleTitle"
              name="roleTitle"
              autoComplete="off"
              value={draft.roleTitle}
              onChange={(event) => updateDraft("roleTitle", event.target.value)}
              placeholder="e.g. Call handler"
              className={cn(portalInputClass, "h-10")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="candidateVolume" className={portalLabelClass}>
              Expected candidates
            </Label>
            <Input
              id="candidateVolume"
              name="candidateVolume"
              autoComplete="off"
              inputMode="numeric"
              value={draft.candidateVolume}
              onChange={(event) =>
                updateDraft("candidateVolume", event.target.value.replace(/\D/g, "").slice(0, 4))
              }
              className={cn(portalInputClass, "h-10")}
            />
            <div className="flex flex-wrap gap-2" aria-label="Expected candidate presets">
              {CANDIDATE_VOLUME_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  variant="outline"
                  onClick={() => updateDraft("candidateVolume", String(preset))}
                  className="h-8 px-3 text-xs"
                >
                  {preset}
                </Button>
              ))}
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              Sets the default capacity for each session you add later.
            </p>
          </div>
          <div className="space-y-2">
            <OptionalDateField
              id="startDate"
              label="Planned start date"
              value={draft.startDate}
              onChange={(value) => updateDraft("startDate", value)}
              min={editing ? undefined : today}
            />
            <p className="text-xs leading-5 text-muted-foreground">
              Sessions can be on this day or later, once the campaign is live.
            </p>
          </div>
          <div className="space-y-2">
            <OptionalDateField
              id="endDate"
              label="End date (optional)"
              value={draft.endDate}
              onChange={(value) => updateDraft("endDate", value)}
              min={draft.startDate || undefined}
            />
            {draft.endDate ? (
              <Button
                type="button"
                variant="link"
                onClick={() => updateDraft("endDate", "")}
                className="h-auto p-0 text-xs"
              >
                Remove end date
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card className={portalHeroPanelClass}>
        <CardHeader className="border-b border-border p-5">
          <CardTitle className="text-base font-bold text-foreground">Delivery</CardTitle>
          <p className="text-sm text-muted-foreground">
            How candidates reach the assessment. This decides how they are verified.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-2 sm:grid-cols-3">
            {DELIVERY_MODES.map((option) => {
              const selected = draft.deliveryMode === option.id;
              const locked =
                (editing?.deliveryLocked && !selected) ||
                (option.id === "remote" && !allowRemoteDelivery) ||
                (option.id === "hybrid" && !allowHybridDelivery);

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={locked}
                  aria-pressed={selected}
                  onClick={() => updateDraft("deliveryMode", option.id)}
                  className={cn(
                    selected ? portalSelectableCardSelectedClass : portalSelectableCardClass,
                    "flex min-h-24 flex-col gap-1.5 p-3.5 text-left",
                    locked && "cursor-not-allowed opacity-50"
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">{option.label}</span>
                    {locked ? (
                      <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    ) : selected ? (
                      <Check className="h-4 w-4 text-primary" aria-hidden="true" />
                    ) : null}
                  </span>
                  <span className="text-xs leading-5 text-muted-foreground">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>

          {editing?.deliveryLocked ? (
            <p className={cn(portalAlertInfoClass, "text-xs leading-5")}>
              Delivery can&apos;t change once a campaign is live.
            </p>
          ) : !allowRemoteDelivery || !allowHybridDelivery ? (
            <p className={cn(portalAlertInfoClass, "text-xs leading-5")}>
              Remote and hybrid delivery need to be switched on for your organisation by a CTRL
              administrator.
            </p>
          ) : null}

          <div className={cn(portalPanelNestedClass, "p-4")}>
            <p className={portalLabelClass}>Candidate verification</p>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground">
              {bypassesEmailConfirmation(draft.deliveryMode)
                ? "Skipped. On-site candidates are identity-checked in the room and start straight from the session access code."
                : "Required. Candidates confirm their email address before they can start an assessment."}
            </p>
          </div>

          {includesOnSiteDelivery(draft.deliveryMode) ? (
            <div className="space-y-2">
              <Label htmlFor="location" className={portalLabelClass}>
                Site or location
              </Label>
              <Input
                id="location"
                name="location"
                autoComplete="off"
                value={draft.location}
                onChange={(event) => updateDraft("location", event.target.value)}
                placeholder="e.g. London assessment centre"
                className={cn(portalInputClass, "h-10")}
              />
              <p className="text-xs leading-5 text-muted-foreground">
                Required for on-site delivery. Pre-fills the room field when you
                create in-person sessions.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button
          type="button"
          onClick={() => setStep("stack")}
          className={cn(portalPrimaryButtonClass, "h-10 px-5")}
        >
          Continue to assessments
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );

  const backToDetails = (
    <div className="flex justify-start">
      <Button
        type="button"
        variant="outline"
        onClick={() => setStep("details")}
        className="h-10 px-4"
      >
        <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
        Back to campaign details
      </Button>
    </div>
  );

  const lockedStackPanel = (
    <div className="space-y-5">
      <Card className={portalHeroPanelClass}>
        <CardHeader className="border-b border-border p-5">
          <CardTitle className="text-base font-bold text-foreground">Assessments</CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          <p className={cn(portalAlertInfoClass, "flex items-start gap-2 text-sm leading-6")}>
            <Lock className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            A candidate has started, so the assessments and weights can&apos;t change. This keeps
            everyone scored in the same way.
          </p>
        </CardContent>
      </Card>
      {backToDetails}
    </div>
  );

  const stackPanel = (
    <div className="space-y-5">
      <Card className={portalHeroPanelClass}>
        <CardHeader className="border-b border-border p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-base font-bold text-foreground">
                Assessment stack
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Pick the assessments candidates will take, then tune each one in place.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <span className={cn(portalBadgeClass, "px-2.5 py-1")}>
                {selectedAssessments.length} of {assessments.length} selected
              </span>
              {selectedAssessments.length > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setLockedSlugs([]);
                    updateDraft("assessmentWeights", buildEqualWeights(draft.assessmentSlugs));
                  }}
                  className="h-8 px-3 text-xs"
                >
                  Distribute equally
                </Button>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 p-5">
          {assessments.length === 0 ? (
            <div className={portalEmptyPanelClass}>
              No assessments are available on your plan yet. Refresh the page, and contact your
              CTRL administrator if this keeps happening.
            </div>
          ) : (
            assessments.map((assessment) => {
              const checked = draft.assessmentSlugs.includes(assessment.slug);
              const Icon = getAssessmentCatalogueIcon(assessment.slug);
              const selectedVersion =
                draft.assessmentVersions[assessment.slug] ??
                defaultVersionFor(assessment);
              const isLocked = lockedSlugs.includes(assessment.slug);

              return (
                <div
                  key={assessment.id}
                  className={cn(
                    checked ? portalSelectableCardSelectedClass : portalSelectableCardClass,
                    "overflow-hidden"
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={checked}
                    onClick={() => toggleAssessment(assessment.slug)}
                    className="grid w-full gap-3 p-4 text-left sm:grid-cols-[auto_1fr_auto] sm:items-start"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                        checked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background"
                      )}
                      aria-hidden="true"
                    >
                      {checked ? <Check className="h-3.5 w-3.5" /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            portalIconWrapClass,
                            "h-10 w-10",
                            checked && "border-primary/30 bg-primary/15 text-primary"
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="break-words text-sm font-bold leading-5 text-foreground">
                              {assessment.title}
                            </span>
                            {isPremiumCatalogueTier(assessment.entitlementTier) ? (
                              <span
                                className={cn(
                                  portalBadgeClass,
                                  "shrink-0 px-2 py-0.5 text-[10px] font-semibold"
                                )}
                              >
                                Premium
                              </span>
                            ) : null}
                          </span>
                          <span className={cn(portalLabelClass, "mt-0.5 block normal-case")}>
                            {assessment.skills.slice(0, 3).join(" · ")}
                          </span>
                        </span>
                      </span>
                      <span className="mt-3 block text-xs leading-5 text-muted-foreground">
                        {assessment.summary}
                      </span>
                    </span>
                    <span className="flex flex-wrap gap-1.5 sm:justify-end">
                      {(() => {
                        const mode = getAssessmentPlatformEntry(assessment.slug)?.timerMode ?? "enforced";
                        return (
                          <>
                            <span className={cn(portalBadgeClass, "px-2 py-0.5")}>
                              {mode === "display_only"
                                ? `About ${assessment.duration}`
                                : assessment.duration}
                            </span>
                            {/* Stage-timed assessments show the estimate alone —
                                the internal timer mode is not useful to a hiring manager. */}
                            {mode === "stage_owned" ? null : (
                              <span className={cn(portalBadgeClass, "px-2 py-0.5 border-primary/30 text-primary font-medium")}>
                                {mode === "display_only" ? "Display Only" : "Enforced Timer"}
                              </span>
                            )}
                          </>
                        );
                      })()}
                      {assessment.passingScore !== null ? (
                        <span className={cn(portalBadgeClass, "px-2 py-0.5")}>
                          Pass {assessment.passingScore}%
                        </span>
                      ) : null}
                    </span>
                  </button>

                  {checked ? (
                    <div className="space-y-4 border-t border-border bg-background/40 p-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label
                            htmlFor={`weight-${assessment.slug}`}
                            className={portalLabelClass}
                          >
                            Weighting
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              id={`weight-${assessment.slug}`}
                              name={`weight-${assessment.slug}`}
                              autoComplete="off"
                              type="number"
                              min="0"
                              max="100"
                              value={draft.assessmentWeights[assessment.slug] ?? 0}
                              disabled={isLocked}
                              onChange={(event) => {
                                // Typing into a field showing "0" leaves "010".
                                // The parse gives the same number the field is
                                // already bound to, so React sees no state change
                                // and the stray zero stays in the DOM — strip it
                                // from the element itself as it is typed.
                                const raw = event.target.value;
                                const trimmed = raw.replace(/^0+(?=\d)/, "");
                                if (trimmed !== raw) event.target.value = trimmed;
                                updateAssessmentWeight(assessment.slug, trimmed);
                              }}
                              className={cn(portalInputClass, "h-10")}
                            />
                            <span className="text-xs font-bold text-muted-foreground">%</span>
                            {draft.assessmentSlugs.length > 1 ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={() => toggleLockSlug(assessment.slug)}
                                className="h-10 w-10 shrink-0"
                                aria-pressed={isLocked}
                                title={
                                  isLocked
                                    ? "Weight locked — other assessments absorb changes"
                                    : "Lock this weight"
                                }
                              >
                                {isLocked ? (
                                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span className="sr-only">
                                  {isLocked ? "Unlock weighting" : "Lock weighting"}
                                </span>
                              </Button>
                            ) : null}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label
                            htmlFor={`threshold-${assessment.slug}`}
                            className={portalLabelClass}
                          >
                            Assessment pass rate
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              id={`threshold-${assessment.slug}`}
                              name={`threshold-${assessment.slug}`}
                              autoComplete="off"
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              value={draft.assessmentThresholds[assessment.slug] ?? 70}
                              onChange={(event) => {
                                const next = Math.max(
                                  0,
                                  Math.min(100, Number.parseInt(event.target.value || "0", 10))
                                );
                                setDraft((current) => ({
                                  ...current,
                                  assessmentThresholds: {
                                    ...current.assessmentThresholds,
                                    [assessment.slug]: next,
                                  },
                                }));
                              }}
                              className={cn(portalInputClass, "h-10")}
                            />
                            <span className="text-xs font-bold text-muted-foreground">%</span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label className={portalLabelClass}>Select module</Label>
                          <Select
                            value={selectedVersion}
                            onValueChange={(value) =>
                              setDraft((current) => ({
                                ...current,
                                assessmentVersions: {
                                  ...current.assessmentVersions,
                                  [assessment.slug]: value,
                                },
                              }))
                            }
                          >
                            <SelectTrigger className={cn(portalInputClass, "h-10 text-sm")}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {getVersionOptions(assessment).map((version) => (
                                <SelectItem key={version.version} value={version.version}>
                                  {version.title || `v${version.version}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {assessment.slug === "typing" ? (
                          <div className="space-y-2">
                            <Label className={portalLabelClass}>Typing difficulty</Label>
                            <Select
                              value={draft.typingDifficulty}
                              onValueChange={(value) =>
                                updateDraft(
                                  "typingDifficulty",
                                  value as CampaignDraft["typingDifficulty"]
                                )
                              }
                            >
                              <SelectTrigger className={cn(portalInputClass, "h-10 text-sm")}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Base">Base</SelectItem>
                                <SelectItem value="Intermediate">Intermediate</SelectItem>
                                <SelectItem value="Extreme">Extreme</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        ) : null}

                        {assessment.slug === "prioritisation" ? (
                          <div className="space-y-2">
                            <Label className={portalLabelClass}>Scoring mode</Label>
                            <Select
                              value={draft.prioritisationScoringMode}
                              onValueChange={(value) =>
                                updateDraft(
                                  "prioritisationScoringMode",
                                  value as CampaignDraft["prioritisationScoringMode"]
                                )
                              }
                            >
                              <SelectTrigger className={cn(portalInputClass, "h-10 text-sm")}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Basic">Basic</SelectItem>
                                <SelectItem value="Advanced">Advanced</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {backToDetails}
    </div>
  );

  return (
    <div className="space-y-5">
      <PortalStepper
        label={editing ? "Campaign sections" : "Campaign setup steps"}
        activeId={step}
        onSelect={(id) => setStep(id as "details" | "stack")}
        steps={[
          {
            id: "details",
            label: "Campaign details",
            description: "Role, dates, delivery",
            complete: detailsComplete,
          },
          {
            id: "stack",
            label: "Assessments",
            description: "Stack and weighting",
            complete: stackComplete,
          },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] xl:items-start">
        {step === "details"
          ? detailsPanel
          : editing?.assessmentsLocked
            ? lockedStackPanel
            : stackPanel}

        <section className="space-y-4 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto xl:overscroll-contain">
          <Card className={portalHeroPanelClass}>
            <CardHeader className="border-b border-border p-5">
              <CardTitle className="text-base font-bold text-foreground">
                Campaign review
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              <dl className="divide-y divide-border">
                <ReviewRow
                  label="Campaign"
                  value={draft.campaignName.trim() || "Not set"}
                />
                <ReviewRow label="Role" value={draft.roleTitle.trim() || "Not set"} />
                <ReviewRow
                  label="Candidates"
                  value={hasValidCandidateVolume ? candidateVolume : "Not set"}
                />
                <ReviewRow
                  label="Planned start"
                  value={
                    draft.startDate
                      ? new Date(`${draft.startDate}T09:00:00`).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "Not set"
                  }
                />
                {draft.endDate ? (
                  <ReviewRow
                    label="Ends"
                    value={new Date(`${draft.endDate}T09:00:00`).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  />
                ) : null}
                <ReviewRow label="Delivery" value={selectedDeliveryMode.label} />
                <ReviewRow
                  label="Email verification"
                  value={
                    bypassesEmailConfirmation(draft.deliveryMode) ? "Skipped" : "Required"
                  }
                />
                {includesOnSiteDelivery(draft.deliveryMode) && draft.location.trim() ? (
                  <ReviewRow label="Location" value={draft.location.trim()} />
                ) : null}
              </dl>

              <div className={cn(portalSelectableCardGroupClass, "space-y-3")}>
                <div className="flex items-center justify-between gap-3">
                  <p className={portalLabelClass}>Selected stack</p>
                  <span
                    className={cn(
                      "text-sm font-semibold tabular-nums",
                      selectedAssessments.length === 0 || assessmentWeightTotal === 100
                        ? "text-foreground"
                        : "text-destructive"
                    )}
                  >
                    {assessmentWeightTotal}%
                  </span>
                </div>
                {selectedAssessments.length === 0 ? (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Nothing selected yet. Choose assessments to build the stack.
                  </p>
                ) : (
                  <ol className="space-y-1.5">
                    {selectedAssessments.map((assessment, index) => (
                      <li
                        key={assessment.slug}
                        className="flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="tabular-nums text-muted-foreground">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="truncate font-medium text-foreground">
                            {assessment.title}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {draft.assessmentWeights[assessment.slug] ?? 0}%
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
                {selectedAssessments.length > 0 && assessmentWeightTotal !== 100 ? (
                  <p className="text-xs leading-5 text-destructive">
                    Weighting must total 100%.
                  </p>
                ) : null}
              </div>

              <div className={cn(portalPanelNestedClass, "flex items-center gap-3 p-4")}>
                <span className={portalIconWrapClass}>
                  <Timer className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className={cn(portalLabelClass, "block")}>Candidate time</span>
                  <span className="text-lg font-bold text-foreground">
                    {formatTotalDuration(totalDurationSeconds)}
                  </span>
                </span>
              </div>

              <PortalRequirementList
                title={editing ? "Before you save" : "Before you go live"}
                requirements={requirements}
                completeLabel={
                  editing ? "Ready to save." : "The campaign is ready to go live."
                }
              />

              {editing ? (
                <Button
                  type="button"
                  disabled={!isReady || saving !== null}
                  onClick={() => void save("changes")}
                  className={cn(portalPrimaryButtonClass, saveButtonClass)}
                >
                  <Save className="mr-2 h-4 w-4" aria-hidden="true" />
                  {saving ? "Saving…" : "Save changes"}
                </Button>
              ) : (
                <div className="space-y-2">
                  <Button
                    type="button"
                    disabled={!isReady || saving !== null}
                    onClick={() => void save("live")}
                    className={cn(portalPrimaryButtonClass, saveButtonClass)}
                  >
                    <Radio className="mr-2 h-4 w-4" aria-hidden="true" />
                    {saving === "live" ? "Going live…" : "Go live"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canSaveDraft || saving !== null}
                    onClick={() => void save("draft")}
                    className={saveButtonClass}
                  >
                    <Save className="mr-2 h-4 w-4" aria-hidden="true" />
                    {saving === "draft" ? "Saving…" : "Save as draft"}
                  </Button>
                  <p className="text-xs leading-5 text-muted-foreground">
                    Once it&apos;s live you can add sessions and invite candidates. A draft can
                    be finished later.
                  </p>
                </div>
              )}

              {errorMessage ? (
                <p className={cn(portalAlertErrorClass, "text-sm leading-5")} aria-live="polite">
                  {errorMessage}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
