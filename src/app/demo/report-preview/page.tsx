// LOCAL PREVIEW ONLY: not committed. Feeds the PR #17 report the scored demo fixtures.
import { notFound } from "next/navigation";
import { ReportPreviewView } from "./report-preview-view";

export default function ReportPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ReportPreviewView />;
}
