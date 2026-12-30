"use client";

import { useState } from "react";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { AskDialog } from "@/components/dashboard/client/portal/ask-dialog";
import { Button } from "@/components/ui/button";
import { useClientPortal } from "@/context/client-portal-provider";
import type { ClientPerson } from "@/types/client-portal";

/** Takes someone out of the client, or cancels their invitation. */
export function RemovePersonDialog({ person, text, onClose, onDone }: {
  person: ClientPerson;
  /** What stops for them. Only shown for someone who has joined. */
  text: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { removePerson } = useClientPortal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await removePerson(person);
      onDone();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "We couldn't do that.");
      setBusy(false);
    }
  };

  return (
    <AskDialog
      title={person.invited ? `Cancel the invitation to ${person.name}?` : `Remove ${person.name}?`}
      about={person.invited
        ? "The link in their email will stop working. You can invite them again."
        : `${text} Any other roles they have stay as they are.`}
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={onClose}>Go back</Button>
          <Button type="button" variant="destructive" className="h-10" disabled={busy} onClick={() => void remove()}>
            {person.invited ? busy ? "Cancelling…" : "Cancel invitation" : busy ? "Removing…" : "Remove"}
          </Button>
        </>
      }
    >
      <Problem text={error} />
    </AskDialog>
  );
}
