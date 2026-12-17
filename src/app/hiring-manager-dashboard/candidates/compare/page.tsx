import { HiringManagerCandidateComparison } from "@/components/dashboard/hiring-manager-candidate-comparison";
import { parseCompareIds } from "@/lib/hiring-manager/candidate-comparison";

type CompareCandidatesPageProps = {
  searchParams: Promise<{ ids?: string | string[] }>;
};

export default async function CompareCandidatesPage({ searchParams }: CompareCandidatesPageProps) {
  const { ids } = await searchParams;
  const raw = Array.isArray(ids) ? ids.join(",") : ids;
  return <HiringManagerCandidateComparison ids={parseCompareIds(raw)} />;
}
