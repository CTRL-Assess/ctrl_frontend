"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { assessorPaths } from "@/lib/assessor-nav";
import { formatInterviewDay, formatTimeRange } from "@/lib/interviews/times";
import type { AssessorInterview } from "@/types/interview.types";
import Link from "next/link";
import { InterviewPlanDetails } from "./interview-plan-details";

/** How to hold one interview, and a way out of it. */
export function AssessorInterviewDetails({ interview, canLeave, busy, onLeave, onClose }: {
  interview: AssessorInterview;
  /** On the day, only the hiring manager can take someone off. */
  canLeave: boolean;
  busy: boolean;
  onLeave: () => void;
  onClose: () => void;
}) {
  const { id, candidateName, role, campaignTitle, startsAt, endsAt, conducting } = interview;
  // They may be part way through pasting the link.
  useHoldPortalRefresh(true);
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[92dvh] max-w-[34rem] gap-0 overflow-y-auto p-0">
        <div className="border-b border-border px-5 pb-4 pt-5 pr-16 sm:px-7 sm:pt-6">
          <DialogTitle className="break-words text-[1.375rem] leading-tight">{candidateName}</DialogTitle>
          <DialogDescription className="mt-1 text-[0.9375rem]">
            <span className="block tabular-nums text-foreground">{formatInterviewDay(startsAt)}, {formatTimeRange(startsAt, endsAt)}</span>
            {role} · {campaignTitle}
          </DialogDescription>
        </div>
        <div className="px-5 py-5 sm:px-7"><InterviewPlanDetails interviewId={id} /></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 sm:px-7">
          {canLeave ? (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button type="button" variant="outline" className="h-10" disabled={busy}>I can&apos;t make it</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Leave this interview?</AlertDialogTitle>
                  <AlertDialogDescription>
                    It stays booked.{conducting.length === 1 ? " Nobody else is conducting it yet." : ""}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Stay</AlertDialogCancel>
                  <AlertDialogAction onClick={onLeave}>Leave</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : <p className="min-w-0 flex-1 basis-56 text-[0.9375rem] text-muted-foreground">If you can&apos;t make it today, ask the hiring manager to take you off.</p>}
          <div className="ml-auto flex flex-wrap gap-2.5">
            <button type="button" className={headerQuietClass} onClick={onClose}>Done</button>
            <Link href={assessorPaths.interview(id)} className={headerMainClass}>Open the interview</Link>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
