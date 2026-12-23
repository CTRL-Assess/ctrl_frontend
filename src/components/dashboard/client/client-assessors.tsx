"use client";

import { useState } from "react";
import { InvitedBadge } from "@/components/dashboard/client/client-invite-parts";
import { RemovePersonDialog } from "@/components/dashboard/client/client-remove-person";
import { PortalPanel, PortalSectionHeader } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { useClientPortal } from "@/context/client-portal-provider";
import type { ClientPerson } from "@/types/client-portal";

/** Who interviews candidates. Hidden until a hiring manager adds the first one. */
export function ClientAssessors() {
  const { assessors } = useClientPortal();
  const [removing, setRemoving] = useState<ClientPerson | null>(null);
  if (assessors.length === 0) return null;

  return (
    <PortalPanel>
      <div className="space-y-4 p-6">
        <PortalSectionHeader
          title="Assessors"
          description="They interview candidates. Hiring managers add them to campaigns, and they don't take a seat."
        />
        <ul className="divide-y divide-border" aria-label="Assessors">
          {assessors.map((assessor) => (
            <li
              key={assessor.id}
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 break-all text-sm font-semibold text-foreground">
                  {assessor.name}
                  <InvitedBadge person={assessor} />
                </div>
                {assessor.invited ? null : (
                  <p className="break-all text-sm text-muted-foreground">{assessor.email}</p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                className="h-11 shrink-0 self-start sm:h-9 sm:self-auto"
                aria-label={
                  assessor.invited
                    ? `Cancel the invitation to ${assessor.name}`
                    : `Remove ${assessor.name}`
                }
                onClick={() => setRemoving(assessor)}
              >
                {assessor.invited ? "Cancel invitation" : "Remove"}
              </Button>
            </li>
          ))}
        </ul>
      </div>
      {removing ? (
        <RemovePersonDialog
          person={removing}
          text="They'll come off every campaign they interview for."
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </PortalPanel>
  );
}
