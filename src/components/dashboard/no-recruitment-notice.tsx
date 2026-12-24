import { PortalAlert } from "@/components/dashboard/portal/portal-ui";

/** Shown to hiring managers when a pass would reach nobody. */
export function NoRecruitmentNotice() {
  return (
    <PortalAlert tone="warning">
      Nobody at your organisation can see candidates you pass on yet. Ask your account owner to
      give someone Final candidates, on their Team page.
    </PortalAlert>
  );
}
