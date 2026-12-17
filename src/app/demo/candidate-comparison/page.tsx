import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoCandidateComparisonView } from "./demo-candidate-comparison-view";

/**
 * Local preview of the hiring-manager comparison, built from the frozen demo
 * reports. Development only: the "extra column" and "mismatch" controls alter
 * fixture metadata to exercise layout and the like-for-like warnings, so this
 * must never be shown as a real example.
 */
export const metadata: Metadata = {
  title: "Candidate comparison preview",
  robots: { index: false, follow: false },
};

export default function DemoCandidateComparisonPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <DemoCandidateComparisonView />;
}
