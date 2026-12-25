import { AssessorShell } from "@/components/assessor/assessor-shell";

export default function AssessorDashboardLayout({ children }: { children: React.ReactNode }) {
  return <AssessorShell>{children}</AssessorShell>;
}
