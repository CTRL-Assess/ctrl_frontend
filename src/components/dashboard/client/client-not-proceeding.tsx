"use client";

import { useState } from "react";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { AskDialog } from "@/components/dashboard/client/portal/ask-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useClientPortal } from "@/context/client-portal-provider";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { NOT_PROCEEDING_REASONS, type NotProceedingReason } from "@/lib/hiring-steps";
import type { ClientSharedCandidate } from "@/types/client-portal";

/** Closes someone's application, with a reason from a fixed list. */
export function NotProceedingDialog({
  candidate,
  onClose,
}: {
  candidate: ClientSharedCandidate;
  onClose: () => void;
}) {
  useHoldPortalRefresh(true);
  const { setHiringStep } = useClientPortal();
  const [reason, setReason] = useState<NotProceedingReason | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      await setHiringStep(candidate, "not_proceeding", reason);
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't save that.");
      setBusy(false);
    }
  };

  return (
    <AskDialog
      title={`Why isn't ${candidate.candidateName} proceeding?`}
      about="The hiring manager gets an email with the reason. The candidate isn't told, so send them a message afterwards."
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={onClose}>Go back</Button>
          <Button type="button" className="h-10" disabled={busy || !reason} onClick={() => void save()}>{busy ? "Saving…" : "Not proceeding"}</Button>
        </>
      }
    >
      <RadioGroup
        aria-label="Reason"
        className="gap-0"
        value={reason ?? ""}
        onValueChange={(value) => setReason(value as NotProceedingReason)}
        disabled={busy}
      >
        {Object.entries(NOT_PROCEEDING_REASONS).map(([key, label]) => (
          <div key={key} className="flex items-center gap-3">
            <RadioGroupItem id={`reason-${key}`} value={key} />
            <Label htmlFor={`reason-${key}`} className="flex min-h-11 flex-1 items-center font-normal">
              {label}
            </Label>
          </div>
        ))}
      </RadioGroup>
      <Problem text={error} />
    </AskDialog>
  );
}
