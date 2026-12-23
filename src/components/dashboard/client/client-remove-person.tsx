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
import { useClientPortal } from "@/context/client-portal-provider";
import type { ClientPerson } from "@/types/client-portal";

/** Takes someone out of the client, or cancels their invitation. */
export function RemovePersonDialog({
  person,
  text,
  onClose,
}: {
  person: ClientPerson;
  /** What stops for them. Only shown for someone who has joined. */
  text: string;
  onClose: () => void;
}) {
  const { removePerson } = useClientPortal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await removePerson(person);
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That could not be done.");
      setBusy(false);
    }
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">
            {person.invited ? `Cancel the invitation to ${person.name}?` : `Remove ${person.name}?`}
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            {person.invited
              ? "The link in their email will stop working. You can invite them again."
              : `${text} Any other roles they have stay as they are.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Problem text={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove()}>
            {person.invited
              ? busy ? "Cancelling…" : "Cancel invitation"
              : busy ? "Removing…" : "Remove"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
