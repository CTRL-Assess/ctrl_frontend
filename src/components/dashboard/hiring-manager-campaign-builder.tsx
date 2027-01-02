"use client";

import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CampaignAssessmentChoice, howLong } from "@/components/dashboard/brief/campaign-assessment-choice";
import { CampaignCopy, type CopiedCampaign } from "@/components/dashboard/brief/campaign-copy";
import { PageHeader, PageHeaderActions, headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { AssessmentMark, BriefCallout, BriefCard, BriefCardTitle, BriefFlag, BriefParts } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { ASSESSMENT_CATALOGUE_DEFAULTS } from "@/lib/assessment-catalog-defaults";
import { preferredAssessmentReleaseVersion } from "@/lib/assessment-platform-registry";
import { isKnownAssessmentSlug } from "@/lib/assessment-slug";
import { assessmentName } from "@/lib/hiring-manager/assessment-matching";
import { copyInto, defaultVersionFor, emptyDraft, type CampaignDraft, type DeliveryMode } from "@/lib/hiring-manager/campaign-draft";
import { ctrlPassMark, passMarkProblem } from "@/lib/hiring-manager/pass-marks";
import { copyInterviewSetup } from "@/lib/interviews/copy-campaign";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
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
    description: "Candidates join from anywhere with an emailed invite.",
  },
  {
    id: "hybrid",
    label: "Hybrid",
    description: "Have on-site and remote sessions in the same campaign.",
  },
];

const CREATE_STEPS = [
  { id: "job", label: "The job", question: "What's the job?" },
  { id: "where", label: "Where", question: "Where will candidates take it?" },
  { id: "weights", label: "Assessments", question: "What will candidates take?" },
  { id: "check", label: "Check and go live", question: "Check and go live" },
] as const;
type CreateStep = (typeof CREATE_STEPS)[number]["id"];

const fieldClass = cn(portalInputClass, "h-11 text-[1rem]");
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

function removeRecordKey<T>(record: Record<string, T>, key: string) {
  const next = { ...record };
  delete next[key];
  return next;
}

/** How long a candidate needs for all of them, from the quickest to the slowest. */
function totalTime(slugs: readonly string[]): string {
  const [least, most] = slugs.reduce<[number, number]>(
    ([low, high], slug) => {
      if (!isKnownAssessmentSlug(slug)) return [low, high];
      const [from = 0, to = from] = ASSESSMENT_CATALOGUE_DEFAULTS[slug].estimatedCompletionTime.split("-").map(Number);
      return [low + from, high + to];
    },
    [0, 0],
  );
  return least === most ? `about ${most} minutes` : `${least} to ${most} minutes`;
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
      .map((slug) => `${slug}:${draft.assessmentWeights[slug]}:${draft.assessmentVersions[slug]}:${draft.passMarks[slug]}`)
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
  const { interviewsOn } = useHiringManagerPortal();
  const [copied, setCopied] = useState<CopiedCampaign | null>(null);
  const [seen, setSeen] = useState<readonly CreateStep[]>(["job"]);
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
      ...selectedAssessments
        .filter(({ slug }) => passMarkProblem(slug, draft.passMarks[slug] ?? ctrlPassMark(slug)))
        .map(({ slug }) => ({ id: `mark-${slug}`, label: `Check the pass mark for ${assessmentName(slug)}`, met: false })),
    ],
    [assessmentWeightTotal, draft.passMarks, hasLoadedAssessments, selectedAssessments]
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
        passMarks: exists
          ? removeRecordKey(current.passMarks, slug)
          : { ...current.passMarks, [slug]: ctrlPassMark(slug) },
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

  /** The chosen assessments, their releases, weights and pass marks, as the API takes them. */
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
            threshold: draft.passMarks[assessment.slug] ?? ctrlPassMark(assessment.slug),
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
    const next = new URLSearchParams(
      isLiveCampaign(campaign) ? { tab: "sessions", create: "1" } : { created: goLive ? "not-live" : "draft" },
    );
    if (copied && interviewsOn) {
      // The campaign is saved by now, so a problem here is said on its page.
      const left = await copyInterviewSetup(copied.id, campaignId).catch(() => null);
      if (left !== 0) next.set("interviews", left === null ? "not-copied" : String(left));
    }
    return `/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignId)}?${next}`;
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
  const time = totalTime(selectedAssessments.map(({ slug }) => slug));
  const weightsAddUp = selectedAssessments.length > 0 && assessmentWeightTotal === 100;
  const place = onSite && draft.location.trim() ? `${delivery.label}, ${draft.location.trim()}` : delivery.label;

  const jobFields = (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="ctrl-field sm:col-span-2">
        <Label htmlFor="campaignName" className={labelClass}>Campaign name</Label>
        <Input
          id="campaignName"
          placeholder=" "
          name="campaignName"
          autoComplete="off"
          value={draft.campaignName}
          onChange={(event) => updateDraft("campaignName", event.target.value)}
          className={fieldClass}
        />
      </div>
      <div className="ctrl-field">
        <Label htmlFor="roleTitle" className={labelClass}>Role title</Label>
        <Input
          id="roleTitle"
          placeholder=" "
          name="roleTitle"
          autoComplete="off"
          value={draft.roleTitle}
          onChange={(event) => updateDraft("roleTitle", event.target.value)}
          aria-describedby="roleTitle-seen"
          className={fieldClass}
        />
        <p id="roleTitle-seen" className="mt-1.5 text-xs text-muted-foreground">Candidates see this, not the campaign name.</p>
      </div>
      <div className="ctrl-field">
        <Label htmlFor="candidateVolume" className={labelClass}>Expected candidates</Label>
        <Input
          id="candidateVolume"
          placeholder=" "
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
      <div role="group" aria-label="How candidates take it" className="grid gap-3 sm:grid-cols-3">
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
        <p className="text-muted-foreground">Want remote or hybrid? Ask CTRL to switch it on.</p>
      ) : null}
      {onSite ? (
        <div className="space-y-2">
          <div className="ctrl-field">
          <Label htmlFor="location" className={labelClass}>Site or location</Label>
          <Input
            id="location"
            placeholder=" "
            name="location"
            autoComplete="off"
            value={draft.location}
            onChange={(event) => updateDraft("location", event.target.value)}
            className={fieldClass}
          />
          </div>
          <p className={hintClass}>We&apos;ll fill this in when you add in-person sessions.</p>
        </div>
      ) : null}
      <p>
        {bypassesEmailConfirmation(draft.deliveryMode)
          ? "You'll check who people are in the room, so they don't need to confirm their email address."
          : "Candidates confirm their email address before they can start."}
      </p>
    </div>
  );

  const weightFields = editing?.assessmentsLocked ? (
    <p>
      Someone has started, so the assessments, weights and pass marks are locked. Everyone is scored the same way.
    </p>
  ) : assessments.length === 0 ? (
    <p>There are no assessments here yet. Refresh the page, or contact CTRL if that doesn&apos;t help.</p>
  ) : (
    <div>
      {selectedAssessments.length > 0 ? (
        <div className="mb-2">
          <BriefParts
            label="How much each assessment counts"
            parts={selectedAssessments.map(({ slug }) => ({
              id: slug,
              name: assessmentName(slug),
              size: Math.max(draft.assessmentWeights[slug] ?? 0, 0.1),
              value: `${draft.assessmentWeights[slug] ?? 0}%`,
            }))}
          />
        </div>
      ) : null}
      <ul className="divide-y divide-border">
        {assessments.map((assessment) => (
          <CampaignAssessmentChoice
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
          {selectedAssessments.length ? <p className="mt-1 text-muted-foreground">That&apos;s {time} for each candidate.</p> : null}
        </div>
        {selectedAssessments.length > 1 ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-10 px-4"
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
        <PageHeader
          title={`Edit ${editing.draft.campaignName}`}
          back={{ href: back, label: "Campaign" }}
          lead={
            editing.assessmentsLocked
              ? "The assessments, weights and pass marks are locked because someone has started."
              : "Assessments, weights and pass marks lock when the first candidate starts."
          }
        >
          <PageHeaderActions>
            <button type="button" className={headerMainClass} disabled={!isReady || saving !== null} onClick={() => void save("changes")}>
              {saving ? "Saving…" : "Save changes"}
            </button>
            <Link className={headerQuietClass} href={back}>Cancel</Link>
          </PageHeaderActions>
        </PageHeader>
        <div className="max-w-[56rem] space-y-5">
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
  const stepFor = (id: string) => (id === "location" ? 1 : detailRequirements.some((one) => one.id === id) ? 0 : 2);
  // Ticks once they've been there and nothing on it is left to do.
  const done = CREATE_STEPS.map(({ id }, index) => id !== "check" && seen.includes(id) && !outstanding.some((item) => stepFor(item.id) === index));
  const go = (to: number) => {
    const { id } = CREATE_STEPS[to]!;
    setStep(id);
    setSeen((all) => (all.includes(id) ? all : [...all, id]));
    window.scrollTo({ top: 0 });
  };
  const missingForDraft = detailRequirements.some(({ met }) => !met);

  return (
    <>
      <PageHeader
        title="Create campaign"
        back={{ href: "/hiring-manager-dashboard/campaigns", label: "Campaigns" }}
        lead="You can change anything until you go live."
      />

      <nav aria-label="Campaign setup steps" className="mb-8">
        <ol className="grid grid-cols-4 gap-2 sm:gap-3">
          {CREATE_STEPS.map(({ id, label }, index) => (
            <li key={id} className="min-w-0">
              <button
                type="button"
                aria-current={id === step ? "step" : undefined}
                onClick={() => go(index)}
                className="group flex w-full flex-col gap-2.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
              >
                <span aria-hidden="true" className={cn("h-1 w-full rounded-full transition-colors duration-200", index <= at ? "bg-primary" : "bg-[hsl(var(--brief-track))] group-hover:bg-muted-foreground/50")} />
                <span className="flex items-center gap-2.5">
                  <span aria-hidden="true" className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-semibold tabular-nums", done[index] || id === step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                    {done[index] ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
                  </span>
                  <span className={cn("min-w-0 text-[0.9375rem] leading-tight max-sm:sr-only", id === step ? "font-semibold" : "font-medium text-muted-foreground group-hover:text-foreground")}>{label}</span>
                  {done[index] ? <span className="sr-only">, done</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="ctrl-split"><div className="ctrl-split-grid">
        <div className="space-y-5">
          {notice ? <PortalAlert tone="error"><p>{notice}</p></PortalAlert> : null}
          {problem}
          <BriefCard aria-labelledby="campaign-question">
            <h2 id="campaign-question" className="text-[1.375rem] font-semibold leading-tight tracking-[-0.01em]">{CREATE_STEPS[at]!.question}</h2>
            {step === "weights" ? (
              <p className="mt-2 max-w-[42rem] text-muted-foreground">
                Choose how much each one counts and its pass mark. These lock when the first candidate starts.
              </p>
            ) : null}
            <div className="mt-6">
              {step === "job" ? (
                <>
                  <CampaignCopy
                    copied={copied}
                    onCopy={(campaign) => {
                      const { draft: next, missing } = copyInto(draft, campaign, assessments);
                      setDraft(next);
                      setLockedSlugs([]);
                      setCopied({ id: campaign.id, name: campaign.name, missing });
                    }}
                    onClear={() => {
                      const { campaignName, candidateVolume: volume, startDate, endDate } = draft;
                      setDraft({ ...emptyDraft, campaignName, candidateVolume: volume, startDate, endDate });
                      setLockedSlugs([]);
                      setCopied(null);
                    }}
                  />
                  {jobFields}
                </>
              ) : step === "where" ? whereFields : step === "weights" ? weightFields : (
                <div className="space-y-8">
                  <section aria-labelledby="campaign-faces">
                    <h3 id="campaign-faces" className="font-semibold">What candidates will do</h3>
                    {selectedAssessments.length ? (
                      <>
                        <p className="text-muted-foreground">They&apos;ll need {time} in total.</p>
                        <ul className="mt-3 divide-y divide-border border-y border-border">
                          {selectedAssessments.map((assessment) => (
                            <li key={assessment.slug} className="flex items-start justify-between gap-6 py-3.5">
                              <div className="min-w-0">
                                <p className="flex items-center gap-2 font-semibold"><AssessmentMark name={assessment.slug} />{assessmentName(assessment.slug)}</p>
                                <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">{assessment.summary}</p>
                              </div>
                              <p className="shrink-0 text-[0.9375rem] tabular-nums">{howLong(assessment)}</p>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : <p className="text-muted-foreground">You haven&apos;t chosen any assessments yet.</p>}
                  </section>
                  <p className="text-muted-foreground">
                    {outstanding.length ? "Finish what's still to do, then you can go live." : "Next you'll add a session and invite people."}
                  </p>
                </div>
              )}
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              {step === "check" ? (
                <Button type="button" className="min-h-11 px-5" disabled={!isReady || saving !== null} onClick={() => void save("live")}>
                  {saving === "live" ? "Going live…" : "Go live"}
                </Button>
              ) : (
                <Button type="button" className="min-h-11 px-5" onClick={() => go(at + 1)}>Next</Button>
              )}
              {at > 0 ? (
                <Button type="button" variant="outline" className="min-h-11 px-5" onClick={() => go(at - 1)}>Back</Button>
              ) : null}
            </div>
          </BriefCard>
        </div>

        <BriefCard boxed aria-labelledby="campaign-so-far" className="ctrl-split-side">
          <h2 id="campaign-so-far" className="text-[0.875rem] font-medium text-muted-foreground">Your campaign</h2>
          <p className={cn("mt-0.5 break-words text-[1.125rem] font-semibold leading-snug", !draft.campaignName.trim() && "font-medium text-muted-foreground")}>{draft.campaignName.trim() || "No name yet"}</p>
          <dl className="mt-4 space-y-3 text-[0.9375rem]">
            <Answer label="Role">{draft.roleTitle.trim() || null}</Answer>
            <Answer label="Where">{seen.includes("where") || copied || draft.location.trim() ? place : null}</Answer>
            <Answer label="Dates">
              {draft.startDate ? `From ${shortDate(draft.startDate)}${draft.endDate ? ` to ${shortDate(draft.endDate)}` : ""}` : null}
            </Answer>
            <Answer label="Candidates">{hasValidCandidateVolume ? `${candidateVolume} expected` : null}</Answer>
          </dl>
          {selectedAssessments.length ? (
            <table className="mt-5 w-full border-t border-border text-[0.9375rem]">
              <caption className="sr-only">Assessments, how much each counts and its pass mark</caption>
              <thead><tr className="text-left text-[0.8125rem] text-muted-foreground"><th scope="col" className="pb-1 pt-4 font-medium">Assessment</th><th scope="col" className="pb-1 pl-2 pt-4 text-right font-medium">Counts</th><th scope="col" className="pb-1 pl-2 pt-4 text-right font-medium">Pass</th></tr></thead>
              <tbody>
                {selectedAssessments.map(({ slug }) => {
                  const mark = draft.passMarks[slug] ?? ctrlPassMark(slug);
                  return (
                    <tr key={slug} className="align-baseline">
                      <th scope="row" className="py-1.5 text-left font-medium"><span className="flex items-baseline gap-2"><AssessmentMark name={slug} />{assessmentName(slug)}</span></th>
                      <td className="py-1.5 pl-2 text-right tabular-nums">{draft.assessmentWeights[slug] ?? 0}%</td>
                      <td className="py-1.5 pl-2 text-right tabular-nums">{Number.isNaN(mark) ? "–" : mark}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : null}
          <div className="mt-5 border-t border-border pt-4">
            {outstanding.length ? (
              <>
                <h3 className="font-semibold">Still to do</h3>
                <ul className="mt-1.5">
                  {outstanding.map(({ id, label }) => (
                    <li key={id}>
                      <button type="button" onClick={() => go(stepFor(id))} className="flex min-h-9 w-full items-start gap-2 rounded-md py-1.5 text-left text-[0.9375rem] leading-snug underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />{label}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : <BriefFlag tone="ok">Ready to go live</BriefFlag>}
            <button type="button" className={cn(headerQuietClass, "mt-4 w-full")} disabled={!canSaveDraft || saving !== null} onClick={() => void save("draft")}>
              {saving === "draft" ? "Saving…" : "Save as draft"}
            </button>
            {missingForDraft ? <p className="mt-2 text-[0.875rem] text-muted-foreground">Finish the first two steps to save it.</p> : null}
          </div>
        </BriefCard>
      </div></div>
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

function Answer({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium">{children ?? <span className="font-normal text-muted-foreground">Not set yet</span>}</dd>
    </div>
  );
}
