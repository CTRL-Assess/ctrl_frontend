"use client";

import { useState } from "react";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useClientPortal } from "@/context/client-portal-provider";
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
      setError(problem instanceof Error ? problem.message : "That could not be saved.");
      setBusy(false);
    }
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">
            Why isn&apos;t {candidate.candidateName} proceeding?
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            The hiring manager gets an email with the reason. The candidate isn&apos;t told, so send
            them a message afterwards.
          </AlertDialogDescription>
        </AlertDialogHeader>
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
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
          <Button type="button" disabled={busy || !reason} onClick={() => void save()}>
            {busy ? "Saving…" : "Not proceeding"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
