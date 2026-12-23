import { AssessorShell } from "@/components/assessor/assessor-shell";

export default function AssessorPortalLayout({ children }: { children: React.ReactNode }) {
  return <AssessorShell demo>{children}</AssessorShell>;
}
