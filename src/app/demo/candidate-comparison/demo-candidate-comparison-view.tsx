"use client";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { CandidateComparisonView } from "@/components/dashboard/candidate-comparison-view";
import fixture from "@/lib/demo/demo-candidate-report.json";
import {
  mapFirebaseReportToHmResult,
  type FirebaseAssignmentAssessmentReport,
} from "@/lib/hm-assessment-progress";
import { validateCandidateReport } from "@/lib/hiring-manager/validate-report";
import type { HiringManagerCandidateReport } from "@/types/hiring-manager.types";

type FixtureCandidate = {
  sessionId: string;
  candidate: { documentId: string; name: string; email: string };
  campaign: { documentId: string; name: string; role: string; assessmentStack: string[] };
  assessmentSession: { documentId: string; name: string; startsAt: string };
  compositeScore: number;
  results: Array<FirebaseAssignmentAssessmentReport & { title: string; weight: number }>;
};

/**
 * The two fully scored fixture candidates, put through the same mapping and
 * validation as the authenticated report, so metrics, pass marks and insights
 * reach the comparison exactly as they would in production.
 */
const FIXTURE_REPORTS: HiringManagerCandidateReport[] = (fixture as { candidates: FixtureCandidate[] }).candidates.map(
  (entry) =>
    validateCandidateReport({
      sessionId: entry.sessionId,
      candidate: entry.candidate,
      campaign: { ...entry.campaign, resolvedStackSummary: null },
      assessmentSession: entry.assessmentSession,
      compositeScore: entry.compositeScore,
      hmDecision: "pending",
      results: entry.results.map((row) => ({ ...mapFirebaseReportToHmResult(row), title: row.title, weight: row.weight })),
    }),
);

/** Repeats the two fixture candidates to fill 3–4 columns, labelled as copies. */
function buildColumns(count: number, mismatch: boolean): HiringManagerCandidateReport[] {
  const base = FIXTURE_REPORTS;
  return Array.from({ length: count }, (_, index) => {
    const source = base[index % base.length]!;
    const copy = index >= base.length;
    const report: HiringManagerCandidateReport = {
      ...source,
      sessionId: copy ? `${source.sessionId}-copy-${index}` : source.sessionId,
      candidate: { ...source.candidate, name: copy ? `${source.candidate.name} (copy)` : source.candidate.name },
    };
    if (!mismatch || index !== count - 1) return report;
    // Last column: typing on another release and call simulation reweighted.
    return {
      ...report,
      results: report.results.map((result) =>
        result.assessment === "typing"
          ? { ...result, metrics: { ...result.metrics, releaseVersion: "1.0.2" } }
          : result.assessment === "call-simulation"
            ? { ...result, weight: 30 }
            : result,
      ),
    };
  });
}

export function DemoCandidateComparisonView() {
  const [count, setCount] = useState(2);
  const [mismatch, setMismatch] = useState(false);
  const reports = useMemo(() => buildColumns(count, mismatch), [count, mismatch]);
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:px-6">
      <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
        <p className="text-xs font-semibold uppercase tracking-wider">Development preview</p>
        <p className="mt-2">
          Comparison built from the two fully scored candidates in demo-candidate-report.json. Extra columns repeat the two candidates, and the mismatch
          option changes one column&apos;s typing version and call-simulation weight to show the warnings.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[2, 3, 4].map((value) => (
            <Button key={value} variant={count === value ? "default" : "outline"} aria-pressed={count === value} onClick={() => setCount(value)}>
              {value} columns
            </Button>
          ))}
          <Button variant={mismatch ? "default" : "outline"} aria-pressed={mismatch} onClick={() => setMismatch((value) => !value)}>
            Simulate mismatch
          </Button>
        </div>
      </div>
      <h1 className="font-display text-2xl font-semibold">Compare candidates</h1>
      <CandidateComparisonView reports={reports} />
    </div>
  );
}
