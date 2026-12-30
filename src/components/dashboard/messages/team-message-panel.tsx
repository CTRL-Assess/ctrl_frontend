"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BriefPill } from "@/components/dashboard/brief/brief-ui";
import { MessagePanel } from "@/components/dashboard/messages/message-panel";
import { loadTeamMessages } from "@/hooks/use-candidate-messages";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { candidateMessages, type CandidateMessage, type ConversationSummary } from "@/lib/candidate-messages";
import { candidateReportHref } from "@/lib/hiring-manager/candidate-rows";

/** One candidate's messages, and a box to reply. */
export function TeamMessagePanel({ conversation, onReport = false, returnTo, onClose }: {
  conversation: ConversationSummary;
  /** Opened from their report, so it needs no link there. */
  onReport?: boolean;
  /** The id of what opened it. */
  returnTo: string;
  onClose: () => void;
}) {
  const { assignmentId, candidateName, campaignId, campaignTitle } = conversation;
  const [thread, setThread] = useState<{ messages: CandidateMessage[]; waiting: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const last = useRef(0);

  const load = useCallback(async () => {
    const asked = ++last.current;
    setProblem(null);
    try {
      const loaded = await candidateMessages.open(assignmentId);
      if (asked === last.current) setThread(loaded);
      return true;
    } catch (reason) {
      if (asked === last.current) setProblem(reason instanceof Error ? reason.message : "We couldn't open these messages.");
      return false;
    }
  }, [assignmentId]);
  useEffect(() => void load(), [load]);
  usePortalReload(load);

  // Only what's on screen counts as dealt with. Anything newer still waits.
  const lastReadId = thread?.messages.at(-1)?.id;
  const changed = async () => void (await Promise.all([load(), loadTeamMessages(true)]));

  return (
    <MessagePanel
      title={candidateName}
      about={campaignTitle}
      status={
        <>
          {thread?.waiting ? <BriefPill tone="now">Waiting for a reply</BriefPill> : null}
          {onReport ? null : <Link href={candidateReportHref({ id: assignmentId, campaignId })} className="rounded-sm text-[0.9375rem] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Open their report</Link>}
        </>
      }
      messages={thread?.messages ?? null}
      problem={problem}
      nothing="They haven't written to you."
      mine={() => false}
      write="Your reply"
      note="They'll see your name, but not your email address. Everyone on this campaign's hiring team can see it."
      send="Send reply"
      sent={async (text, idempotencyKey) => {
        if (!lastReadId) return;
        await candidateMessages.reply(assignmentId, { text, lastReadId, idempotencyKey });
        await changed();
      }}
      other={thread?.waiting && lastReadId ? {
        label: "Doesn't need a reply",
        run: async () => {
          await candidateMessages.done(assignmentId, lastReadId);
          await changed();
        },
      } : null}
      returnTo={returnTo}
      onTryAgain={() => void load()}
      onClose={onClose}
    />
  );
}
