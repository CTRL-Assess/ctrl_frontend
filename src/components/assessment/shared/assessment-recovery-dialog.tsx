"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  portalDialogShellClass,
  portalInputClass,
  portalPanelNestedClass,
} from "@/components/dashboard/portal/portal-design-tokens";
import {
  resolveRecoveryContentVersion,
  resolveRecoveryVersionOptions,
} from "@/lib/assessment-recovery-versions";
import {
  AssessmentAttemptService,
  type AssessmentRecoveryMode,
  type CandidateAssessmentAttempt,
} from "@/services/assessment-attempt.service";
import {
  formatAssessmentSlugLabel,
  TIMED_ASSESSMENT_SLUGS,
} from "@/lib/assessment-result-status";

type VersionCatalog = Record<string, Array<{ version: string; title: string }>>;

type AssessmentRecoveryDialogProps = {
  attempt: CandidateAssessmentAttempt | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRecovered?: () => void;
  recoverFn?: (input: {
    candidateSessionDocumentId: string;
    assessmentSlug: string;
    action: AssessmentRecoveryMode;
    contentVersion?: string | null;
    attemptDocumentId?: string | null;
  }) => Promise<CandidateAssessmentAttempt>;
  versionsUrl?: string;
};

export function AssessmentRecoveryDialog({
  attempt,
  open,
  onOpenChange,
  onRecovered,
  recoverFn = AssessmentAttemptService.recover.bind(AssessmentAttemptService),
  versionsUrl = "/api/admin/assessment-versions",
}: AssessmentRecoveryDialogProps) {
  const [action, setAction] = useState<AssessmentRecoveryMode>("resume");
  const [contentVersion, setContentVersion] = useState("");
  const [versions, setVersions] = useState<VersionCatalog>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedSlug = attempt?.assessmentSlug ?? "";
  const isTimed = selectedSlug ? TIMED_ASSESSMENT_SLUGS.has(selectedSlug) : false;
  const versionOptions = useMemo(
    () =>
      resolveRecoveryVersionOptions(
        versions[selectedSlug],
        attempt?.contentVersion,
      ),
    [attempt?.contentVersion, selectedSlug, versions],
  );

  useEffect(() => {
    if (!open || !selectedSlug) return;

    const url = new URL(versionsUrl, window.location.origin);
    url.searchParams.set("slug", selectedSlug);

    void fetch(url.toString(), { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { data: {} }))
      .then((body: { data?: VersionCatalog | Array<{ version: string; title: string }> }) => {
        if (Array.isArray(body.data)) {
          setVersions({ [selectedSlug]: body.data });
          return;
        }
        setVersions(body.data ?? {});
      })
      .catch(() => setVersions({}));
  }, [open, selectedSlug, versionsUrl]);

  useEffect(() => {
    if (!attempt) return;
    setAction(isTimed ? "restart" : "resume");
    setContentVersion(
      attempt.contentVersion?.trim() || versionOptions[0]?.version || "1.0.0",
    );
    setSubmitError(null);
  }, [attempt, isTimed, versionOptions]);

  const handleRecover = async () => {
    if (!attempt?.candidateSessionDocumentId || !attempt.assessmentSlug) return;

    try {
      setSubmitting(true);
      setSubmitError(null);
      await recoverFn({
        candidateSessionDocumentId: attempt.candidateSessionDocumentId,
        assessmentSlug: attempt.assessmentSlug,
        action,
        contentVersion: resolveRecoveryContentVersion(
          action,
          contentVersion,
          attempt.contentVersion,
          versionOptions,
        ),
        attemptDocumentId: attempt.documentId ?? null,
      });
      onOpenChange(false);
      onRecovered?.();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "We couldn't recover the assessment");
    } finally {
      setSubmitting(false);
    }
  };

  const singleVersionRestart = action === "restart" && versionOptions.length === 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(portalDialogShellClass, "max-w-lg")}>
        <DialogHeader>
          <DialogTitle>Recover the assessment</DialogTitle>
          <DialogDescription>
            Let the candidate carry on from their saved work, or start again with a new random set
            of questions.
          </DialogDescription>
        </DialogHeader>

        {attempt ? (
          <div className="space-y-4">
            <div className={cn(portalPanelNestedClass, "p-4 text-sm")}>
              <p className="font-medium text-foreground">
                {formatAssessmentSlugLabel(attempt.assessmentSlug ?? "assessment")}
              </p>
              <p className="mt-1 text-muted-foreground">
                {attempt.candidateSession?.campaign?.name ?? "Unknown campaign"}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="recovery-action">What should happen</Label>
              <Select
                value={action}
                onValueChange={(value) => setAction(value as AssessmentRecoveryMode)}
              >
                <SelectTrigger id="recovery-action" className={portalInputClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="resume" disabled={isTimed}>
                    Carry on from saved work
                  </SelectItem>
                  <SelectItem value="restart">
                    Start again with new random questions
                  </SelectItem>
                </SelectContent>
              </Select>
              {isTimed ? (
                <p className="text-xs text-muted-foreground">
                  Candidates can&apos;t carry on part-way through a timed assessment. Starting again
                  gives them new random questions from the version you choose.
                </p>
              ) : null}
            </div>

            {action === "restart" ? (
              <div className="space-y-2">
                <Label htmlFor="content-version">Version of the questions</Label>
                {singleVersionRestart ? (
                  <p className={cn(portalPanelNestedClass, "px-3 py-2 text-sm text-foreground")}>
                    {versionOptions[0].title} ({versionOptions[0].version}). They&apos;ll get a new random set from this version.
                  </p>
                ) : (
                  <Select value={contentVersion} onValueChange={setContentVersion}>
                    <SelectTrigger id="content-version" className={portalInputClass}>
                      <SelectValue placeholder="Choose a version" />
                    </SelectTrigger>
                    <SelectContent>
                      {versionOptions.map((option) => (
                        <SelectItem key={option.version} value={option.version}>
                          {option.title} ({option.version})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            ) : null}

            {attempt.snapshot ? (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-muted-foreground">
                <div className="mb-1 flex items-center gap-2 font-medium text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  What was saved
                </div>
                <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-all">
                  {JSON.stringify(attempt.snapshot, null, 2)}
                </pre>
              </div>
            ) : null}

            {submitError ? <p className="text-sm text-destructive">{submitError}</p> : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={() => void handleRecover()} disabled={submitting || !attempt}>
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Recovering…
              </>
            ) : (
              <>
                <RotateCcw className="mr-2 h-4 w-4" />
                Recover
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
