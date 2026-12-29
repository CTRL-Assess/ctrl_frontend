"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageHeaderActions, headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { CandidateComparisonView } from "@/components/dashboard/candidate-comparison-view";
import {
  HiringManagerPortalClientService,
  type HiringManagerCandidateReport as Report,
} from "@/services/hiring-manager-portal-client.service";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { buildCandidateComparison, compareHref, MAX_COMPARE, MIN_COMPARE } from "@/lib/hiring-manager/candidate-comparison";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; reports: Report[]; failed: string[] }
  | { status: "error"; message: string };

/**
 * Loads each candidate's existing report in parallel. At most four requests a
 * minute, which keeps well inside the per-user `hm-candidate-report` read limit.
 */
export function HiringManagerCandidateComparison({ ids }: { ids: string[] }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const key = ids.join(",");
  const valid = ids.length >= MIN_COMPARE && ids.length <= MAX_COMPARE;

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
            errors.push(outcome.reason instanceof Error ? outcome.reason.message : "We couldn't load the report.");
          }
        });
        if (reports.length < MIN_COMPARE) {
          setState({ status: "error", message: errors[0] ?? "We couldn't load the reports." });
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
  // Swaps in new results without emptying the page. If any can't be loaded, what's there stays.
  usePortalReload(async () => {
    if (!valid || state.status !== "ready" || state.failed.length) {
      if (valid && state.status !== "loading") retry();
      return true;
    }
    const reports = await Promise.all(ids.map((id) => HiringManagerPortalClientService.getCandidateReport(id)));
    setState((now) => (now === state ? { status: "ready", reports, failed: [] } : now));
    return true;
  });

  const ready = valid && state.status === "ready" ? state : null;
  const comparison = ready ? buildCandidateComparison(ready.reports) : null;
  const alike = comparison?.sameCampaign && !comparison.overall.warnings.length && !comparison.assessments.some((row) => row.warnings.length > 0);
  const first = ready?.reports.find((report) => (report.hmDecision ?? "pending") === "pending");
  return (
    <>
      <PageHeader
        title={ready ? `Compare ${ready.reports.length} candidates` : "Compare candidates"}
        back={{ href: "/hiring-manager-dashboard/candidates", label: "Candidates" }}
        lead={
          comparison?.sameCampaign ? (
            <>
              All from {comparison.campaignNames[0]}.
              {alike ? " They took the same assessments with the same weights, so the scores can be compared." : " Some of their assessments differ, so check the marked rows."}
              <span className="block">Scores aren&apos;t a recommendation to hire. Read each full report before you decide.</span>
            </>
          ) : "Only compare candidates who took the same assessments with the same weights."
        }
      >
        <PageHeaderActions>
          {first ? <Link className={headerMainClass} href={reportHref(first)}>Start with {first.candidate.name}</Link> : null}
          <Link className={headerQuietClass} href="/hiring-manager-dashboard/candidates">Change who you compare</Link>
        </PageHeaderActions>
      </PageHeader>

      {!valid ? (
        <BriefEmpty title={`Choose ${MIN_COMPARE} to ${MAX_COMPARE} candidates`}>
          Tick them in the candidates list, then choose Compare. They need to be from the same campaign.
        </BriefEmpty>
      ) : state.status === "loading" ? (
        <BriefLoading label={`Loading ${ids.length} candidate reports…`} rows={5} />
      ) : state.status === "error" ? (
        <PortalAlert><p>{state.message}</p><Button variant="outline" className="mt-3 min-h-10 px-4" onClick={retry}>Try again</Button></PortalAlert>
      ) : (
        <div className="space-y-5">
          {state.failed.length > 0 ? (
            <PortalAlert>
              <p>{state.failed.length} of {ids.length} reports couldn&apos;t be loaded, so they aren&apos;t shown.</p>
              <Button variant="outline" className="mt-3 min-h-10 px-4" onClick={retry}>Try again</Button>
            </PortalAlert>
          ) : null}
          <CandidateComparisonView reports={state.reports} reportHref={reportHref} />
        </div>
      )}
    </>
  );
}
