"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Columns3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HiringManagerPageHeader } from "@/components/dashboard/hiring-manager-page-header";
import { usePortalBreadcrumbDetail } from "@/components/dashboard/portal/portal-shell";
import { CandidateComparisonView } from "@/components/dashboard/candidate-comparison-view";
import {
  HiringManagerPortalClientService,
  type HiringManagerCandidateReport as Report,
} from "@/services/hiring-manager-portal-client.service";
import { compareHref, MAX_COMPARE, MIN_COMPARE } from "@/lib/hiring-manager/candidate-comparison";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; reports: Report[]; failed: string[] }
  | { status: "error"; message: string };

/**
 * Loads each candidate's existing report once, in parallel. At most four
 * requests per load and no polling, which keeps well inside the per-user
 * `hm-candidate-report` read limit; Refresh is manual.
 */
export function HiringManagerCandidateComparison({ ids }: { ids: string[] }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const key = ids.join(",");
  const valid = ids.length >= MIN_COMPARE && ids.length <= MAX_COMPARE;
  usePortalBreadcrumbDetail("Compare");

  useEffect(() => {
    if (!valid) return;
    let disposed = false;
    setState({ status: "loading" });
    const requested = key.split(",");
    void Promise.allSettled(requested.map((id) => HiringManagerPortalClientService.getCandidateReport(id))).then(
      (outcomes) => {
        if (disposed) return;
        const reports: Report[] = [];
        const failed: string[] = [];
        const errors: string[] = [];
        outcomes.forEach((outcome, index) => {
          if (outcome.status === "fulfilled") reports.push(outcome.value);
          else {
            failed.push(requested[index] ?? "");
            errors.push(outcome.reason instanceof Error ? outcome.reason.message : "Report could not be loaded.");
          }
        });
        if (reports.length < MIN_COMPARE) {
          setState({ status: "error", message: errors[0] ?? "The reports could not be loaded." });
        } else {
          setState({ status: "ready", reports, failed });
        }
      },
    );
    return () => {
      disposed = true;
    };
  }, [key, valid, attempt]);

  const reportHref = useCallback(
    (report: Report) =>
      `/hiring-manager-dashboard/candidates/${encodeURIComponent(report.sessionId)}/?campaignId=${encodeURIComponent(report.campaign.documentId)}&candidateSessionId=${encodeURIComponent(report.sessionId)}&returnUrl=${encodeURIComponent(compareHref(ids))}`,
    [ids],
  );
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  return (
    <div className="max-w-7xl space-y-5">
      <Button variant="outline" className="min-h-11" asChild>
        <Link href="/hiring-manager-dashboard/candidates">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to candidates
        </Link>
      </Button>
      <HiringManagerPageHeader
        eyebrow="Candidate workspace"
        title="Compare candidates"
        description="Side-by-side scores, standards and follow-up points for candidates on the same campaign."
        icon={Columns3}
      />

      {!valid && (
        <p role="alert" className="rounded-lg border border-border p-5 text-sm">
          Choose {MIN_COMPARE} to {MAX_COMPARE} candidates from the same campaign on the{" "}
          <Link href="/hiring-manager-dashboard/candidates" className="font-medium underline underline-offset-4">
            candidates list
          </Link>{" "}
          to compare them.
        </p>
      )}
      {valid && state.status === "loading" && (
        <p role="status" className="rounded-lg border border-border p-6 text-sm">
          Loading {ids.length} candidate reports…
        </p>
      )}
      {valid && state.status === "error" && (
        <div role="alert" className="space-y-2 rounded-lg border border-destructive p-4 text-sm">
          <p>{state.message}</p>
          <Button variant="outline" className="min-h-11" onClick={retry}>
            Retry
          </Button>
        </div>
      )}
      {valid && state.status === "ready" && (
        <>
          {state.failed.length > 0 && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive p-4 text-sm">
              <p>
                {state.failed.length} of {ids.length} reports could not be loaded and are left out.
              </p>
              <Button variant="outline" className="min-h-11" onClick={retry}>
                Retry
              </Button>
            </div>
          )}
          <div className="flex justify-end">
            <Button variant="ghost" className="min-h-11" onClick={retry}>
              Refresh
            </Button>
          </div>
          <CandidateComparisonView reports={state.reports} reportHref={reportHref} />
        </>
      )}
    </div>
  );
}
