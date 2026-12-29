"use client";

import { Mail } from "lucide-react";
import { CandidateEmailInvitesPanel } from "@/components/dashboard/candidate-email-invites-panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { getHmSessionDisplayName } from "@/lib/hiring-manager/session-display";
import type { HiringManagerSessionListItem } from "@/types/hiring-manager.types";

/** Invites people to a session without opening its page. */
export function InviteByEmail({ session, onSent }: { session: HiringManagerSessionListItem; onSent: () => Promise<unknown> }) {
  const name = getHmSessionDisplayName(session);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-9 px-3 text-xs">
          <Mail className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Invite by email<span className="sr-only"> to {name}</span>
        </Button>
      </DialogTrigger>
      {/* A stray click beside it would lose the addresses they've typed. */}
      <DialogContent className="max-h-[85dvh] overflow-y-auto" onInteractOutside={(event) => event.preventDefault()}>
        <div className="pr-10">
          <DialogTitle className="break-words text-[1.25rem] leading-tight">Invite people to {name}</DialogTitle>
          <DialogDescription className="mt-1 text-[0.9375rem]">Each person gets an email with a link to join.</DialogDescription>
        </div>
        <CandidateEmailInvitesPanel
          show="email"
          inPopup
          sessionId={session.id}
          deliveryMode={session.type}
          candidateCount={session.candidateCount}
          candidateLimit={session.candidateLimit}
          pendingInvites={session.pendingInvites}
          onInvitesSent={async () => { await onSent(); }}
        />
      </DialogContent>
    </Dialog>
  );
}
