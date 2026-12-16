import type { HiringManagerCandidateReport, HiringManagerAssessmentResult } from "@/types/hiring-manager.types";

/** Public, fictional presentation examples from the approved report v0.3 sample. */
export type DemoProfile = "complete" | "pending";

const stack = [
  { documentId: "demo-typing", slug: "typing", displayName: "Typing Assessment", weight: 20 },
  { documentId: "demo-sjt", slug: "situational-judgement", displayName: "Situational Judgement Assessment", weight: 30 },
  { documentId: "demo-call", slug: "call-simulation", displayName: "Call Simulation Assessment", weight: 50 },
];

function result(index: number, score: number | null, publicHighlights: Array<{ kind: "strength"; title: string; evidence: string }> = []): HiringManagerAssessmentResult {
  const item = stack[index]!;
  return {
    id: item.documentId,
    campaignAssessmentId: item.documentId,
    assessment: item.slug,
    title: item.displayName,
    weight: item.weight,
    score: score === null ? "—" : `${score}`,
    numericScore: score,
    assessmentStatus: score === null ? "marking" : "completed",
    metrics: { publicHighlights, releaseVersion: "Example v1" },
  };
}

function report(profile: DemoProfile): HiringManagerCandidateReport {
  const pending = profile === "pending";
  return {
    sessionId: `demo-${profile}`,
    candidate: { documentId: `demo-${profile}`, name: pending ? "Morgan Lee" : "Jordan Taylor" },
    campaign: {
      documentId: "example-client",
      name: "Example client",
      role: "Contact handler",
      assessmentStack: stack.map((item) => item.slug),
      resolvedStackSummary: { assessments: stack, weightsTotal: 100, resolvedAt: "2026-12-04T15:00:00Z" },
    },
    assessmentSession: null,
    results: [
      result(0, 82, [{ kind: "strength", title: "Typing accuracy", evidence: "Maintained 98% accuracy at 58 WPM in this fictional example." }]),
      result(1, 74),
      result(2, pending ? null : 68, pending ? [] : [{ kind: "strength", title: "Call recording", evidence: "Retained the main incident and location details in this fictional example." }]),
    ],
    compositeScore: pending ? null : 72.6,
    hmDecision: "pending",
  };
}

export const DEMO_REPORTS = [
  { profile: "complete" as const, label: "Jordan Taylor", summary: "Complete fictional example", report: report("complete") },
  { profile: "pending" as const, label: "Morgan Lee", summary: "One result pending", report: report("pending") },
];
