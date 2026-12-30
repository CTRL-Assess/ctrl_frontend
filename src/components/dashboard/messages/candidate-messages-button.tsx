"use client";

import { useId, useState } from "react";
import { MessageSquare } from "lucide-react";
import { TeamMessagePanel } from "@/components/dashboard/messages/team-message-panel";
import { useTeamMessages } from "@/hooks/use-candidate-messages";
import { cn } from "@/lib/utils";

/**
 * Opens what someone has written to the hiring team, wherever their name is.
 * It stands out until it's answered, and isn't there if they've never written.
 */
export function CandidateMessagesButton({ assignmentId, onReport, className }: { assignmentId: string; onReport?: boolean; className?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const conversation = useTeamMessages().list?.find((one) => one.assignmentId === assignmentId);
  if (!conversation) return null;
  const { candidateName, waiting } = conversation;
  return (
    <>
      <button
        id={id}
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[0.875rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden [@media(pointer:coarse)]:min-h-11",
          waiting ? "border-primary bg-primary/10 hover:bg-primary/20" : "border-[hsl(var(--brief-button-border))] bg-card hover:bg-muted",
          className,
        )}
      >
        <MessageSquare className={cn("h-4 w-4", waiting > 0 && "text-primary")} aria-hidden="true" />
        {waiting ? waiting === 1 ? "Message to answer" : `${waiting} messages to answer` : "Messages"}
        <span className="sr-only">from {candidateName}</span>
      </button>
      {open ? <TeamMessagePanel conversation={conversation} onReport={onReport} returnTo={id} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
