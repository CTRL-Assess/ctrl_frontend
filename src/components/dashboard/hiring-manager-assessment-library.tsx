"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AssessmentPremiumBadge } from "@/components/dashboard/assessment-premium-badge";
import { AssessmentVersionPreview } from "@/components/dashboard/assessment-version-preview";
import { PageHeader, PageHeaderActions, headerMainClass } from "@/components/dashboard/brief/page-header";
import { AssessmentMark, BriefCard, BriefCardTitle, BriefEmpty } from "@/components/dashboard/brief/brief-ui";
import { portalDetailDialogContentClass } from "@/components/dashboard/portal/portal-dialog-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { preferredAssessmentReleaseVersion } from "@/lib/assessment-platform-registry";
import type { HiringManagerAssessment } from "@/services/hiring-manager-assessments.service";
import { assessmentName } from "@/lib/hiring-manager/assessment-matching";
import { cn } from "@/lib/utils";

type HiringManagerAssessmentLibraryProps = {
  assessments: HiringManagerAssessment[];
  /** Why they couldn't be loaded. */
  notice?: string | null;
};

function defaultVersionFor(assessment: HiringManagerAssessment): string {
  const preferred = preferredAssessmentReleaseVersion(assessment.slug);
  const versions = assessment.availableVersions;
  if (versions.some((entry) => entry.version === preferred)) {
    return preferred;
  }
  return versions[0]?.version ?? preferred;
}

export function HiringManagerAssessmentLibrary({
  assessments,
  notice,
}: HiringManagerAssessmentLibraryProps) {
  const [selected, setSelected] = useState<HiringManagerAssessment | null>(null);
  const [previewVersion, setPreviewVersion] = useState<string>("");

  useEffect(() => {
    if (!selected) {
      setPreviewVersion("");
      return;
    }
    setPreviewVersion(defaultVersionFor(selected));
  }, [selected]);

  const selectedVersionOption = useMemo(() => {
    if (!selected) return null;
    return (
      selected.availableVersions.find((entry) => entry.version === previewVersion) ??
      selected.availableVersions[0] ??
      null
    );
  }, [previewVersion, selected]);

  return (
    <>
      <PageHeader title="Assessments">
        <PageHeaderActions>
          <Link className={headerMainClass} href="/hiring-manager-dashboard/campaigns/create">Create campaign</Link>
        </PageHeaderActions>
      </PageHeader>
      {notice ? <PortalAlert className="mb-5"><p>{notice}</p></PortalAlert> : null}
      {assessments.length === 0 && !notice ? (
        <BriefEmpty title="No assessments yet">
          Assessments show here once CTRL switches them on for your organisation.
        </BriefEmpty>
      ) : null}
      <ul className="grid gap-4 lg:grid-cols-2">
        {assessments.map((assessment) => (
          <li key={assessment.id}>
            <BriefCard boxed className="flex h-full flex-col">
              <BriefCardTitle className="flex items-center gap-2"><AssessmentMark name={assessment.slug ?? assessment.title} />{assessmentName(assessment.slug ?? assessment.title)}</BriefCardTitle>
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {assessment.duration}
                <AssessmentPremiumBadge entitlementTier={assessment.entitlementTier} />
              </p>
              <p className="mt-2 text-muted-foreground">{assessment.summary}</p>
              <Skills skills={assessment.skills} />
              <button
                type="button"
                className="mt-auto inline-flex min-h-11 items-center gap-2 self-start rounded-md pt-3 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setSelected(assessment)}
              >
                See details<span className="sr-only"> of {assessmentName(assessment.slug ?? assessment.title)}</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </BriefCard>
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className={cn(portalDetailDialogContentClass, "max-w-3xl")}>
          {selected ? (
            <>
              <DialogHeader className="shrink-0 px-6 pb-5 pr-14 pt-7 text-left sm:px-6">
                <DialogTitle className="text-[1.375rem] leading-tight">{assessmentName(selected.slug ?? selected.title)}</DialogTitle>
                <DialogDescription className="text-[1rem] leading-relaxed">
                  {selected.duration}. {selected.summary}
                </DialogDescription>
              </DialogHeader>
              <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-8 sm:px-6">
                {selected.availableVersions.length > 0 ? (
                  <div className="ctrl-field space-y-2">
                    <Label htmlFor="library-version" className="text-[1rem] font-semibold">Version</Label>
                    <Select value={previewVersion} onValueChange={setPreviewVersion}>
                      <SelectTrigger id="library-version" className={cn(portalInputClass, "h-11 text-[1rem]")}>
                        <SelectValue placeholder="Choose a version" />
                      </SelectTrigger>
                      <SelectContent>
                        {selected.availableVersions.map((version) => (
                          <SelectItem key={version.version} value={version.version}>
                            {version.title || `v${version.version}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <p className="text-muted-foreground">This assessment doesn&apos;t have a version you can choose yet.</p>
                )}
                {selectedVersionOption?.description || selectedVersionOption?.previewSamples?.length || selectedVersionOption?.audioPreview?.src ? (
                  <AssessmentVersionPreview slug={selected.slug} version={selectedVersionOption} />
                ) : null}
                <div>
                  <h3 className="font-semibold">What it measures</h3>
                  <Skills skills={selected.skills} />
                </div>
                {selected.whyItMatters ? (
                  <div>
                    <h3 className="font-semibold">Why it matters</h3>
                    <p className="mt-1 text-muted-foreground">{selected.whyItMatters}</p>
                  </div>
                ) : null}
                <div>
                  <h3 className="font-semibold">Pass mark</h3>
                  <p className="mt-1 text-muted-foreground">
                    {selected.passingScore === null ? "You set this in each campaign." : `${selected.passingScore}%, and you can change it in each campaign.`}
                  </p>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Skills({ skills }: { skills: readonly string[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {skills.map((skill) => <li key={skill} className="rounded-md bg-muted px-2.5 py-1 text-[0.9375rem] font-medium">{skill}</li>)}
    </ul>
  );
}
