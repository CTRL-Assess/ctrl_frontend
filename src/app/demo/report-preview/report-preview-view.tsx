"use client";
// LOCAL PREVIEW ONLY: not committed.
import { useState } from "react";
import { CandidateResultsView } from "@/components/dashboard/candidate-results-view";
import { mapFirebaseReportToHmResult, type FirebaseAssignmentAssessmentReport } from "@/lib/hm-assessment-progress";
import { validateCandidateReport } from "@/lib/hiring-manager/validate-report";
import type { HiringManagerAssessmentResult } from "@/types/hiring-manager.types";
import fixture from "@/lib/demo/demo-candidate-report.json";

type Row = FirebaseAssignmentAssessmentReport & { title: string; weight: number };
type Entry = { profile: string; sessionId: string; candidate: { documentId: string; name: string; email: string };
  campaign: { documentId: string; name: string; role: string; assessmentStack: string[] };
  assessmentSession: { documentId: string; name: string; startsAt: string }; compositeScore: number; results: Row[] };

const reports = (fixture as unknown as { candidates: Entry[] }).candidates.map((entry) => validateCandidateReport({
  sessionId: entry.sessionId,
  candidate: entry.candidate,
  campaign: { ...entry.campaign, resolvedStackSummary: {
    assessments: entry.results.map((row) => ({ documentId: row.campaignAssessmentId, slug: row.assessmentSlug, displayName: row.title, weight: row.weight })),
    weightsTotal: 100, resolvedAt: "2026-12-08T10:00:00Z" } },
  assessmentSession: entry.assessmentSession,
  compositeScore: entry.compositeScore,
  hmDecision: "pending",
  results: entry.results.map((row) => ({ ...mapFirebaseReportToHmResult(row), title: row.title, weight: row.weight })),
}));

const evidenceUrl = (_id: string, result: HiringManagerAssessmentResult) =>
  `/api/demo/report-preview/evidence?campaignAssessmentId=${encodeURIComponent(result.campaignAssessmentId ?? "")}`;

export function ReportPreviewView() {
  const [index, setIndex] = useState(0);
  const report = reports[index]!;
  return <div className="px-4 py-8 sm:px-6">
    <div className="mx-auto mb-6 flex max-w-4xl gap-2">
      {reports.map((item, i) => <button key={item.sessionId} onClick={() => setIndex(i)} className={`rounded-md border px-3 py-2 text-sm ${i === index ? "bg-primary text-primary-foreground" : "border-border"}`}>{item.candidate.name}</button>)}
    </div>
    <CandidateResultsView report={report} onRefresh={() => {}} evidenceUrl={evidenceUrl} />
  </div>;
}
