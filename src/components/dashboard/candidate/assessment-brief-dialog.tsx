"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, Monitor, PlayCircle, Shield } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  portalBadgeClass,
  portalDialogShellClass,
  portalIconWrapLgClass,
  portalPanelNestedClass,
} from "@/components/dashboard/portal/portal-design-tokens";

export type AssessmentBrief = {
  title: string;
  description: string;
  duration?: string;
  icon: LucideIcon;
  href: string;
};

type AssessmentBriefDialogProps = {
  assessment: AssessmentBrief | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: () => void;
};

export function AssessmentBriefDialog({
  assessment,
  open,
  onOpenChange,
  onStart,
}: AssessmentBriefDialogProps) {
  if (!assessment) return null;

  const Icon = assessment.icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(portalDialogShellClass, "overflow-hidden sm:max-w-[480px]")}>
        <DialogHeader className="pr-10">
          <div className="flex items-start gap-3">
            <span className={portalIconWrapLgClass}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <DialogTitle className="font-display text-lg font-bold tracking-tight">
                {assessment.title}
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed">
                Read this before you start. Your answers are sent securely when you finish.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {assessment.description}
          </p>

          <div className="flex flex-wrap gap-2">
            {assessment.duration ? (
              <Badge className={cn("gap-1.5 rounded-lg px-2.5 py-1", portalBadgeClass)}>
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {assessment.duration}
              </Badge>
            ) : null}
            <Badge className={cn("gap-1.5 rounded-lg px-2.5 py-1", portalBadgeClass)}>
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              Best on a computer
            </Badge>
            <Badge className={cn("gap-1.5 rounded-lg px-2.5 py-1", portalBadgeClass)}>
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Secure mode
            </Badge>
          </div>

          <ul className={cn(portalPanelNestedClass, "space-y-2 p-4 text-sm text-muted-foreground")}>
            <li>Find a quiet place with a stable internet connection.</li>
            <li>Allow pop-ups if your browser asks. Assessments open in a secure window.</li>
            <li>Don&apos;t refresh or leave the page once you&apos;ve started.</li>
          </ul>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl font-semibold"
              onClick={() => onOpenChange(false)}
            >
              Not yet
            </Button>
            <Button
              type="button"
              className="h-10 gap-2 rounded-xl font-semibold"
              onClick={() => {
                onOpenChange(false);
                onStart();
              }}
            >
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
              Continue to checks
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
