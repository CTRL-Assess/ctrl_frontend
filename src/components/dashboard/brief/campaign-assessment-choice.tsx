"use client";

import { useId, useState } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { AssessmentMark, BriefFlag } from "@/components/dashboard/brief/brief-ui";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAssessmentPlatformEntry } from "@/lib/assessment-platform-registry";
import { isPremiumCatalogueTier } from "@/lib/client/entitlements";
import { assessmentName } from "@/lib/hiring-manager/assessment-matching";
import { defaultVersionFor, getVersionOptions, type CampaignDraft } from "@/lib/hiring-manager/campaign-draft";
import { ctrlPassMark, lowestPassMark, passMarkProblem } from "@/lib/hiring-manager/pass-marks";
import { cn } from "@/lib/utils";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";

const LEVELS: Record<string, string> = { typing: "Three passages: easy, intermediate and advanced." };
const isTimed = (slug: string) => (getAssessmentPlatformEntry(slug)?.timerMode ?? "enforced") === "enforced";
/** How long one takes, as a candidate would want to know. */
export const howLong = ({ slug, duration }: HiringManagerAssessment) =>
  isTimed(slug) ? `${duration}, timed` : `About ${duration}`;

const stepper = "flex h-11 w-10 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40";
const numberField = "h-11 rounded-none border-0 bg-transparent px-0 text-center text-[1.0625rem] font-semibold tabular-nums [appearance:textfield] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-offset-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";
const fieldBox = "flex items-center overflow-hidden rounded-lg border border-input bg-card";
const fieldLabel = "mb-1.5 block text-[0.9375rem] font-medium text-foreground";

/** One assessment: whether it's used, how much it counts, and the score that passes. */
export function CampaignAssessmentChoice({ assessment, draft, chosen, fixed, canFix, onToggle, onToggleFixed, onWeight, onChange }: {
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
  const { slug } = assessment;
  const title = assessmentName(slug);
  const weight = draft.assessmentWeights[slug] ?? 0;
  const mark = draft.passMarks[slug] ?? ctrlPassMark(slug);
  const problem = passMarkProblem(slug, mark);
  const ours = ctrlPassMark(slug);
  const lowest = lowestPassMark(slug);
  const single = draft.assessmentSlugs.length < 2;
  const versions = getVersionOptions(assessment);
  const more = canFix || versions.length > 1;
  return (
    <li className="py-5">
      <label className="flex min-w-0 cursor-pointer items-start gap-4">
        <Checkbox checked={chosen} onCheckedChange={onToggle} className="mt-0.5 h-[1.375rem] w-[1.375rem] shrink-0 rounded-[0.375rem] border-input" />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 break-words font-semibold">
            <AssessmentMark name={slug} />
            {title}
            {isPremiumCatalogueTier(assessment.entitlementTier) ? <span className="font-normal text-muted-foreground">Premium</span> : null}
          </span>
          <span className="block text-[0.9375rem] text-muted-foreground">{howLong(assessment)}{LEVELS[slug] ? `. ${LEVELS[slug]}` : null}</span>
        </span>
      </label>
      {chosen ? (
        <div className="mt-4 pl-[2.375rem]">
          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <div>
              <Label htmlFor={`weight-${slug}`} className={fieldLabel}><span aria-hidden="true">Counts for</span><span className="sr-only">Weighting for {title}, out of 100</span></Label>
              <div className="flex items-center gap-2">
                <div className={fieldBox}>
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
                    className={cn(numberField, "w-14")}
                  />
                  <button type="button" className={stepper} disabled={fixed || single || weight >= 100} onClick={() => onWeight(String(weight + 5))} aria-label={`Raise ${title} by 5`}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <span className="text-muted-foreground">%</span>
              </div>
            </div>
            <div>
              <Label htmlFor={`pass-mark-${slug}`} className={fieldLabel}>Pass mark<span className="sr-only"> for {title}</span></Label>
              <div className="flex items-center gap-2">
                <div className={cn(fieldBox, problem && "border-destructive")}>
                  <Input
                    id={`pass-mark-${slug}`}
                    name={`pass-mark-${slug}`}
                    autoComplete="off"
                    type="number"
                    min={lowest}
                    max="100"
                    step="1"
                    value={Number.isNaN(mark) ? "" : mark}
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={`pass-mark-note-${slug}`}
                    onChange={({ target }) => onChange("passMarks", { ...draft.passMarks, [slug]: target.value === "" ? Number.NaN : Number(target.value) })}
                    className={cn(numberField, "w-20")}
                  />
                </div>
                <span className="text-[0.9375rem] text-muted-foreground">out of 100</span>
              </div>
            </div>
          </div>
          <div id={`pass-mark-note-${slug}`} role="status" className="mt-2.5 text-[0.9375rem] text-muted-foreground">
            {problem ? (
              <BriefFlag tone="bad">{problem}</BriefFlag>
            ) : mark < ours ? (
              <BriefFlag tone="warn">This is lower than CTRL&apos;s pass mark of {ours}.</BriefFlag>
            ) : null}
            {lowest > 1 ? <p className={cn((problem || mark < ours) && "mt-1")}>The lowest you can set is {lowest}. Its scoring fails anyone below that.</p> : null}
          </div>
          {more ? (
            <>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`settings-${slug}`}
                onClick={() => setOpen((value) => !value)}
                className="mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-md text-left text-[0.9375rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                More settings<span className="sr-only"> for {title}</span>
                <ChevronDown className={cn("h-4 w-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
              </button>
              {open ? (
                <div id={`settings-${slug}`} className="mt-2 space-y-4">
                  {versions.length > 1 ? (
                    <Choice
                      label="Version"
                      value={draft.assessmentVersions[slug] ?? defaultVersionFor(assessment)}
                      options={versions.map(({ version, title: name }) => ({ value: version, label: name || `v${version}` }))}
                      onChange={(value) => onChange("assessmentVersions", { ...draft.assessmentVersions, [slug]: value })}
                    />
                  ) : null}
                  {canFix ? (
                    <label className="flex min-h-10 cursor-pointer items-center gap-3 text-[0.9375rem]">
                      <Checkbox checked={fixed} onCheckedChange={onToggleFixed} className="h-5 w-5 rounded-[0.375rem] border-input" />
                      Keep this weight the same when I change the others
                    </label>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="ctrl-field max-w-md">
      <Label htmlFor={id} className={fieldLabel}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className={cn(portalInputClass, "h-11 text-[1rem]")}><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
