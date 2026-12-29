"use client";

import { useState } from "react";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { AskDialog } from "@/components/dashboard/client/portal/ask-dialog";
import { Button } from "@/components/ui/button";
import { useClientPortal } from "@/context/client-portal-provider";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import type { ClientSharedCandidate } from "@/types/client-portal";

/** Asks first, because the candidate isn't told. Afterwards it offers to tell them. */
export function HiredDialog({ candidate, onClose, onMessage }: { candidate: ClientSharedCandidate; onClose: () => void; onMessage: () => void }) {
  const { setHiringStep } = useClientPortal();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = candidate.candidateName;
  useHoldPortalRefresh(true);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await setHiringStep(candidate, "hired");
      setDone(true);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AskDialog
      title={done ? `${name} is marked as hired` : `Mark ${name} as hired?`}
      about={done ? "They haven't been told yet. You can send them a message now." : "The candidate isn't told. You can send them a message afterwards."}
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={onClose}>{done ? "Not now" : "Go back"}</Button>
          {done ? (
            <Button key="message" type="button" autoFocus className="h-10" onClick={onMessage}>Send message</Button>
          ) : (
            <Button key="hired" type="button" className="h-10" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Mark as hired"}</Button>
          )}
        </>
      }
    >
      <Problem text={error} />
    </AskDialog>
  );
}
