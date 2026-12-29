"use client";

import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BriefPanel, BriefPanelActions, briefPanelMainClass, briefPanelQuietClass } from "@/components/dashboard/brief/brief-panel";
import { BriefCallout, BriefCard, BriefCardTitle, BriefFlag, BriefParts } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { getAssessmentPlatformEntry, preferredAssessmentReleaseVersion } from "@/lib/assessment-platform-registry";
import { isPremiumCatalogueTier } from "@/lib/client/entitlements";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";
import {
  HiringManagerPortalClientService,
  type HiringManagerCampaignListItem,
} from "@/services/hiring-manager-portal-client.service";
import type { CampaignDetailsInput } from "@/lib/hiring-manager/campaign-details";
import { isLiveCampaign } from "@/lib/hiring-manager/campaign-status";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { cn } from "@/lib/utils";
import { OptionalDateField } from "@/components/dashboard/portal/optional-datetime-fields";

interface CampaignBuilderProps {
  assessments: HiringManagerAssessment[];
  allowRemoteDelivery?: boolean;
  allowHybridDelivery?: boolean;
  /** Why the assessments couldn't be loaded. */
  notice?: string | null;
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
    description: "Candidates come to a site and start with an access code.",
  },
  {
    id: "remote",
    label: "Remote",
    description: "Candidates join from anywhere, using an emailed invite.",
  },
  {
    id: "hybrid",
    label: "Hybrid",
    description: "Have on-site and remote sessions in the same campaign.",
  },
];

const CREATE_STEPS = [
  { id: "job", label: "What's the job?" },
  { id: "where", label: "Where will candidates take it?" },
  { id: "weights", label: "How much does each assessment count?" },
  { id: "check", label: "Check and go live" },
] as const;
type CreateStep = (typeof CREATE_STEPS)[number]["id"];

const fieldClass = cn(portalInputClass, "h-12 text-[1.0625rem]");
const labelClass = "text-[1rem] font-semibold text-foreground";
const hintClass = "text-[0.9375rem] text-muted-foreground";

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
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} minutes`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return `${hours} ${hours === 1 ? "hour" : "hours"}${remaining ? ` ${remaining} minutes` : ""}`;
}

const shortDate = (value: string) =>
  new Date(`${value}T09:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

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
  notice,
  editing,
}: CampaignBuilderProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<CampaignDraft>(editing?.draft ?? emptyDraft);
  const [lockedSlugs, setLockedSlugs] = useState<string[]>([]);
  const [step, setStep] = useState<CreateStep>("job");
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
        ? [{ id: "end", label: "Choose an end date that isn't before the start date", met: false }]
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
        label: "Choose at least one assessment",
        met: hasLoadedAssessments,
      },
      {
        id: "weights",
        label: "Make the weights add up to 100%",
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
        throw new Error(body.error || "We couldn't save the assessments.");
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
      throw new Error(body.error || "We couldn't create the campaign.");
    }

    const campaign = body.data?.campaign;
    const campaignId = campaign?.documentId ?? campaign?.id;
    if (!campaign || !campaignId) {
      throw new Error("The campaign was created, but we couldn't open it. Find it in Campaigns.");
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
        error instanceof Error ? error.message : "We couldn't save the campaign."
      );
    } finally {
      setSaving(null);
    }
  };

  const delivery = DELIVERY_MODES.find((option) => option.id === draft.deliveryMode) ?? DELIVERY_MODES[0];
  const onSite = includesOnSiteDelivery(draft.deliveryMode);
  const outstanding = requirements.filter(({ met }) => !met);
  const weightsAddUp = selectedAssessments.length > 0 && assessmentWeightTotal === 100;
  const place = onSite && draft.location.trim() ? `${delivery.label}, ${draft.location.trim()}` : delivery.label;

  const jobFields = (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="campaignName" className={labelClass}>Campaign name</Label>
        <Input
          id="campaignName"
          name="campaignName"
          autoComplete="off"
          value={draft.campaignName}
          onChange={(event) => updateDraft("campaignName", event.target.value)}
          className={fieldClass}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="roleTitle" className={labelClass}>Role title</Label>
        <Input
          id="roleTitle"
          name="roleTitle"
          autoComplete="off"
          value={draft.roleTitle}
          onChange={(event) => updateDraft("roleTitle", event.target.value)}
          className={fieldClass}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="candidateVolume" className={labelClass}>Expected candidates</Label>
        <Input
          id="candidateVolume"
          name="candidateVolume"
          autoComplete="off"
          inputMode="numeric"
          value={draft.candidateVolume}
          onChange={(event) =>
            updateDraft("candidateVolume", event.target.value.replace(/\D/g, "").slice(0, 4))
          }
          className={fieldClass}
        />
      </div>
      <div className="space-y-2">
        <OptionalDateField
          id="startDate"
          label="Planned start date"
          value={draft.startDate}
          onChange={(value) => updateDraft("startDate", value)}
          min={editing ? undefined : today}
        />
        <p className={hintClass}>Sessions can be on this day or later.</p>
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
          <Button type="button" variant="link" onClick={() => updateDraft("endDate", "")} className="h-auto min-h-0 p-0">
            Remove end date
          </Button>
        ) : null}
      </div>
    </div>
  );

  const whereFields = (
    <div className="space-y-6">
      <div role="group" aria-label="How candidates take it" className="grid gap-3 lg:grid-cols-3">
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
                "flex flex-col gap-1 rounded-[0.625rem] border p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55",
                selected ? "border-primary bg-primary/[0.06] ring-1 ring-primary" : "border-input hover:bg-muted",
              )}
            >
              <span className="font-semibold">{option.label}</span>
              <span className={hintClass}>{option.description}</span>
            </button>
          );
        })}
      </div>
      {editing?.deliveryLocked ? (
        <p className="text-muted-foreground">This can&apos;t change once a campaign is live.</p>
      ) : !allowRemoteDelivery || !allowHybridDelivery ? (
        <p className="text-muted-foreground">Ask CTRL to switch on remote and hybrid delivery for your organisation.</p>
      ) : null}
      {onSite ? (
        <div className="space-y-2">
          <Label htmlFor="location" className={labelClass}>Site or location</Label>
          <Input
            id="location"
            name="location"
            autoComplete="off"
            value={draft.location}
            onChange={(event) => updateDraft("location", event.target.value)}
            className={fieldClass}
          />
          <p className={hintClass}>We&apos;ll fill this in when you add in-person sessions.</p>
        </div>
      ) : null}
      <p>
        {bypassesEmailConfirmation(draft.deliveryMode)
          ? "You check who people are in the room, so candidates don't need to confirm their email address."
          : "Candidates confirm their email address before they can start."}
      </p>
    </div>
  );

  const weightFields = editing?.assessmentsLocked ? (
    <p>
      A candidate has started, so the assessments and weights can&apos;t change. This keeps everyone
      scored in the same way.
    </p>
  ) : assessments.length === 0 ? (
    <p>Your organisation doesn&apos;t have any assessments yet. Refresh the page, and contact CTRL if this keeps happening.</p>
  ) : (
    <div>
      {selectedAssessments.length > 0 ? (
        <div className="mb-2">
          <BriefParts
            label="How much each assessment counts"
            parts={selectedAssessments.map(({ slug, title }) => ({
              id: slug,
              name: title,
              size: Math.max(draft.assessmentWeights[slug] ?? 0, 0.1),
              value: `${draft.assessmentWeights[slug] ?? 0}%`,
            }))}
          />
        </div>
      ) : null}
      <ul className="divide-y divide-border">
        {assessments.map((assessment) => (
          <AssessmentChoice
            key={assessment.id}
            assessment={assessment}
            draft={draft}
            chosen={draft.assessmentSlugs.includes(assessment.slug)}
            fixed={lockedSlugs.includes(assessment.slug)}
            canFix={
              draft.assessmentSlugs.length > 1 &&
              (lockedSlugs.includes(assessment.slug) || draft.assessmentSlugs.length - lockedSlugs.length > 1)
            }
            onToggle={() => toggleAssessment(assessment.slug)}
            onToggleFixed={() => toggleLockSlug(assessment.slug)}
            onWeight={(value) => updateAssessmentWeight(assessment.slug, value)}
            onChange={updateDraft}
          />
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
        <div>
          {weightsAddUp ? (
            <BriefFlag tone="ok">Weights add up to 100%.</BriefFlag>
          ) : selectedAssessments.length ? (
            <BriefFlag tone="bad">Weights add up to {assessmentWeightTotal}%. They need to be 100%.</BriefFlag>
          ) : (
            <p className="font-medium">Choose at least one assessment.</p>
          )}
          {totalDurationSeconds > 0 ? (
            <p className="mt-1 text-muted-foreground">Each candidate will need about {formatTotalDuration(totalDurationSeconds)}.</p>
          ) : null}
        </div>
        {selectedAssessments.length > 1 ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-12 px-6"
            onClick={() => {
              setLockedSlugs([]);
              updateDraft("assessmentWeights", buildEqualWeights(draft.assessmentSlugs));
            }}
          >
            Share evenly
          </Button>
        ) : null}
      </div>
    </div>
  );

  const problem = errorMessage ? <PortalAlert tone="error"><p>{errorMessage}</p></PortalAlert> : null;

  if (editing) {
    const back = `/hiring-manager-dashboard/campaigns/${editing.campaignId}`;
    return (
      <>
        <BriefPanel
          title={`Edit ${editing.draft.campaignName}`}
          back={{ href: back, label: "Campaign" }}
          lead={
            editing.assessmentsLocked
              ? "You can change the details. The assessments and weights are locked because a candidate has started."
              : "You can change the details at any time. Assessments and weights lock when the first candidate starts."
          }
        >
          <BriefPanelActions>
            <button type="button" className={briefPanelMainClass} disabled={!isReady || saving !== null} onClick={() => void save("changes")}>
              {saving ? "Saving…" : "Save changes"}
            </button>
            <Link className={briefPanelQuietClass} href={back}>Cancel</Link>
          </BriefPanelActions>
        </BriefPanel>
        <div className="space-y-5">
          {problem}
          {outstanding.length ? <Outstanding title="Before you save" items={outstanding} /> : null}
          <FormCard title="Details">{jobFields}</FormCard>
          <FormCard title="Where candidates take it">{whereFields}</FormCard>
          <FormCard title="Assessments and weights">{weightFields}</FormCard>
        </div>
      </>
    );
  }

  const at = CREATE_STEPS.findIndex(({ id }) => id === step);
  const answers: Record<CreateStep, string | null> = {
    job: draft.campaignName.trim()
      ? `${draft.campaignName.trim()}${hasValidCandidateVolume ? `, ${candidateVolume} candidates` : ""}`
      : null,
    where: at > 0 || draft.location.trim() ? place : null,
    weights: selectedAssessments.length
      ? `${selectedAssessments.length} ${selectedAssessments.length === 1 ? "assessment" : "assessments"}, ${assessmentWeightTotal}% in total`
      : null,
    check: null,
  };
  const go = (to: number) => {
    setStep(CREATE_STEPS[to]!.id);
    window.scrollTo({ top: 0 });
  };
  const missingForDraft = detailRequirements.filter(({ met }) => !met);

  return (
    <>
      <BriefPanel
        title="Create campaign"
        back={{ href: "/hiring-manager-dashboard/campaigns", label: "Campaigns" }}
        lead="You can change any answer until you go live."
      >
        <nav aria-label="Campaign setup steps" className="-mx-3">
          <ol className="grid gap-1">
            {CREATE_STEPS.map(({ id, label }, index) => (
              <li key={id}>
                <button
                  type="button"
                  aria-current={id === step ? "step" : undefined}
                  onClick={() => go(index)}
                  className={cn(
                    "flex min-h-12 w-full flex-col justify-center rounded-[0.625rem] px-3 py-2.5 text-left transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    id === step ? "bg-card font-semibold text-foreground" : "font-medium text-muted-foreground",
                  )}
                >
                  {label}
                  {answers[id] ? <span className="block break-words text-[0.9375rem] font-normal">{answers[id]}</span> : null}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div>
          <button type="button" className={briefPanelQuietClass} disabled={!canSaveDraft || saving !== null} onClick={() => void save("draft")}>
            {saving === "draft" ? "Saving…" : "Save as draft"}
          </button>
          {missingForDraft.length ? (
            <p className="mt-3 text-[0.9375rem] text-muted-foreground">
              {draft.campaignName.trim() ? `To save it: ${missingForDraft.map(({ label }) => label.charAt(0).toLowerCase() + label.slice(1)).join(", ")}.` : "You can save it once you've answered the first two questions."}
            </p>
          ) : null}
        </div>
      </BriefPanel>

      <div className="space-y-5">
        {notice ? <PortalAlert tone="error"><p>{notice}</p></PortalAlert> : null}
        {problem}
        <BriefCard aria-labelledby="campaign-question">
          <p className={hintClass}>Question {at + 1} of {CREATE_STEPS.length}</p>
          <h2 id="campaign-question" className="mt-1 text-[1.625rem] font-semibold leading-tight tracking-[-0.015em]">{CREATE_STEPS[at]!.label}</h2>
          {step === "weights" ? (
            <p className="mt-2 max-w-[52rem] text-muted-foreground">
              Choose the assessments and how much each one counts. The weights need to add up to 100%. They lock when the first candidate starts, so everyone is scored the same way.
            </p>
          ) : null}
          <div className="mt-6">
            {step === "job" ? jobFields : step === "where" ? whereFields : step === "weights" ? weightFields : (
              <div className="space-y-6">
                <dl className="divide-y divide-border border-y border-border">
                  <Answer label="Campaign" onChange={() => go(0)}>{draft.campaignName.trim() || "Not set"}</Answer>
                  <Answer label="Role" onChange={() => go(0)}>{draft.roleTitle.trim() || "Not set"}</Answer>
                  <Answer label="Expected candidates" onChange={() => go(0)}>{hasValidCandidateVolume ? candidateVolume : "Not set"}</Answer>
                  <Answer label="Dates" onChange={() => go(0)}>
                    {draft.startDate ? `Starts on ${shortDate(draft.startDate)}${draft.endDate ? `, ends on ${shortDate(draft.endDate)}` : ""}` : "Not set"}
                  </Answer>
                  <Answer label="Where" onChange={() => go(1)}>{place}</Answer>
                  <Answer label="Assessments" onChange={() => go(2)}>
                    {selectedAssessments.length
                      ? selectedAssessments.map(({ slug, title }) => <span key={slug} className="block">{title}, {draft.assessmentWeights[slug] ?? 0}%</span>)
                      : "None chosen"}
                  </Answer>
                </dl>
                {outstanding.length ? <Outstanding title="Before you go live" items={outstanding} /> : null}
                <p className="text-muted-foreground">Once it&apos;s live you can add sessions and invite candidates.</p>
              </div>
            )}
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            {step === "check" ? (
              <Button type="button" className="min-h-12 px-6 text-[1.0625rem]" disabled={!isReady || saving !== null} onClick={() => void save("live")}>
                {saving === "live" ? "Going live…" : "Go live"}
              </Button>
            ) : (
              <Button type="button" className="min-h-12 px-6 text-[1.0625rem]" onClick={() => go(at + 1)}>Next</Button>
            )}
            {at > 0 ? (
              <Button type="button" variant="outline" className="min-h-12 px-6 text-[1.0625rem]" onClick={() => go(at - 1)}>Back</Button>
            ) : null}
          </div>
        </BriefCard>
      </div>
    </>
  );
}

function FormCard({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <BriefCard aria-labelledby={id}>
      <BriefCardTitle id={id} className="mb-5">{title}</BriefCardTitle>
      {children}
    </BriefCard>
  );
}

function Outstanding({ title, items }: { title: string; items: readonly { id: string; label: string }[] }) {
  return (
    <BriefCallout title={title}>
      <ul className="list-disc space-y-1 pl-5">
        {items.map(({ id, label }) => <li key={id}>{label}</li>)}
      </ul>
    </BriefCallout>
  );
}

function Answer({ label, onChange, children }: { label: string; onChange: () => void; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 py-3.5 sm:grid-cols-[13rem_minmax(0,1fr)_auto]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-start-1 break-words font-medium sm:col-start-2">{children}</dd>
      <dd className="col-start-2 row-start-1 sm:col-start-3">
        <button type="button" onClick={onChange} className="-my-2 min-h-11 rounded-md px-1 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Change<span className="sr-only"> {label.toLowerCase()}</span>
        </button>
      </dd>
    </div>
  );
}

/** One assessment: whether it's used, how much it counts, and its settings. */
function AssessmentChoice({
  assessment,
  draft,
  chosen,
  fixed,
  canFix,
  onToggle,
  onToggleFixed,
  onWeight,
  onChange,
}: {
  assessment: HiringManagerAssessment;
  draft: CampaignDraft;
  chosen: boolean;
  /** Its weight stays put when the others change. */
  fixed: boolean;
  canFix: boolean;
  onToggle: () => void;
  onToggleFixed: () => void;
  onWeight: (value: string) => void;
  onChange: <Key extends keyof CampaignDraft>(key: Key, value: CampaignDraft[Key]) => void;
}) {
  const [open, setOpen] = useState(false);
  const { slug, title } = assessment;
  const weight = draft.assessmentWeights[slug] ?? 0;
  const threshold = draft.assessmentThresholds[slug] ?? 70;
  const single = draft.assessmentSlugs.length < 2;
  const timed = (getAssessmentPlatformEntry(slug)?.timerMode ?? "enforced") === "enforced";
  const stepper = "flex h-12 w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40";
  return (
    <li className="py-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex min-w-0 flex-1 basis-64 cursor-pointer items-start gap-5">
          <Checkbox checked={chosen} onCheckedChange={onToggle} className="mt-1 h-[1.375rem] w-[1.375rem] shrink-0 rounded-[0.375rem] border-input" />
          <span className="min-w-0">
            <span className="block break-words font-semibold">
              {title}
              {isPremiumCatalogueTier(assessment.entitlementTier) ? <span className="ml-2 font-normal text-muted-foreground">Premium</span> : null}
            </span>
            <span className="block text-muted-foreground">{timed ? `${assessment.duration}, timed` : `About ${assessment.duration}`}</span>
          </span>
        </label>
        {chosen ? (
          <div className="flex items-center gap-2">
            <Label htmlFor={`weight-${slug}`} className="sr-only">Weighting for {title}, out of 100</Label>
            <div className="flex items-center overflow-hidden rounded-[0.625rem] border border-input bg-card">
              <button type="button" className={stepper} disabled={fixed || single || weight <= 0} onClick={() => onWeight(String(weight - 5))} aria-label={`Lower ${title} by 5`}>
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <Input
                id={`weight-${slug}`}
                name={`weight-${slug}`}
                autoComplete="off"
                type="number"
                min="0"
                max="100"
                value={weight}
                disabled={fixed || single}
                onChange={(event) => {
                  // Typing into a field showing "0" leaves "010". The parse gives
                  // the same number the field already has, so React changes
                  // nothing: take the stray zero off as it's typed.
                  const raw = event.target.value;
                  const trimmed = raw.replace(/^0+(?=\d)/, "");
                  if (trimmed !== raw) event.target.value = trimmed;
                  onWeight(trimmed);
                }}
                className="h-12 w-16 rounded-none border-0 bg-transparent px-0 text-center text-[1.0625rem] font-semibold tabular-nums [appearance:textfield] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-offset-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button type="button" className={stepper} disabled={fixed || single || weight >= 100} onClick={() => onWeight(String(weight + 5))} aria-label={`Raise ${title} by 5`}>
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <span className="text-muted-foreground">%</span>
          </div>
        ) : null}
      </div>
      {chosen ? (
        <div className="mt-1 pl-[2.625rem]">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`settings-${slug}`}
            onClick={() => setOpen((value) => !value)}
            className="inline-flex min-h-11 items-center gap-2 rounded-md text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Pass mark {threshold}%, and settings<span className="sr-only"> for {title}</span>
            <ChevronDown className={cn("h-4 w-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
          </button>
          {open ? (
            <div id={`settings-${slug}`} className="mt-3 grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`threshold-${slug}`} className={labelClass}>Pass mark, out of 100</Label>
                <Input
                  id={`threshold-${slug}`}
                  name={`threshold-${slug}`}
                  autoComplete="off"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={threshold}
                  onChange={(event) =>
                    onChange("assessmentThresholds", {
                      ...draft.assessmentThresholds,
                      [slug]: Math.max(0, Math.min(100, Number.parseInt(event.target.value || "0", 10))),
                    })
                  }
                  className={fieldClass}
                />
              </div>
              <Choice
                label="Version"
                value={draft.assessmentVersions[slug] ?? defaultVersionFor(assessment)}
                options={getVersionOptions(assessment).map(({ version, title: name }) => ({ value: version, label: name || `v${version}` }))}
                onChange={(value) => onChange("assessmentVersions", { ...draft.assessmentVersions, [slug]: value })}
              />
              {slug === "typing" ? (
                <Choice
                  label="Typing difficulty"
                  value={draft.typingDifficulty}
                  options={["Base", "Intermediate", "Extreme"].map((value) => ({ value, label: value }))}
                  onChange={(value) => onChange("typingDifficulty", value as CampaignDraft["typingDifficulty"])}
                />
              ) : null}
              {slug === "prioritisation" ? (
                <Choice
                  label="Scoring mode"
                  value={draft.prioritisationScoringMode}
                  options={["Basic", "Advanced"].map((value) => ({ value, label: value }))}
                  onChange={(value) => onChange("prioritisationScoringMode", value as CampaignDraft["prioritisationScoringMode"])}
                />
              ) : null}
              {canFix ? (
                <label className="flex min-h-12 cursor-pointer items-center gap-3 sm:col-span-2">
                  <Checkbox checked={fixed} onCheckedChange={onToggleFixed} className="h-[1.375rem] w-[1.375rem] rounded-[0.375rem] border-input" />
                  Keep this weight the same when I change the others
                </label>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className={labelClass}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className={fieldClass}><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
