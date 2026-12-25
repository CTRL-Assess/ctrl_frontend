import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HiringManagerCandidateReport } from "@/components/dashboard/hiring-manager-candidate-report";
import { HiringManagerCandidatesView } from "@/components/dashboard/hiring-manager-candidates-view";

/**
 * The real candidate list, or one report with `?report=<id>`, outside the
 * signed-in area so e2e/smoke/rejection-emails.smoke.ts can open them. It has
 * no data of its own: the test supplies the API responses. Development only.
 */
export const metadata: Metadata = {
  title: "Candidate list preview",
  robots: { index: false, follow: false },
};

export default async function DemoHiringManagerCandidatesPage({
  searchParams,
}: {
  searchParams: Promise<{ report?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { report } = await searchParams;
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {report ? <HiringManagerCandidateReport candidateId={report} embedded /> : <HiringManagerCandidatesView />}
    </main>
  );
}
