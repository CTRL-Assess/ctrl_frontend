"use client";

import { useState, type ReactNode, type RefObject } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CALL_COPY, CONFIRM_DESCRIPTION, LANDING_STEPS, type CallNumber } from "./copy";
import { useSoundCheck } from "./sound-check";

/**
 * A call's welcome page (CTRL's "landing"): what happens next, then Next →
 * "Are you ready for …?" → Yes. "Back to previous page" closes the dialog
 * and stays here; nothing starts until Yes.
 */
export function CallWelcome({
  id,
  callNumber,
  headingRef,
  onConfirm,
  briefing,
  busy = false,
  children,
}: {
  id: string;
  callNumber: CallNumber;
  headingRef?: RefObject<HTMLHeadingElement>;
  onConfirm: () => void;
  /** Optional spoken instructions: never required before Next. */
  briefing?: { playing: boolean; toggle: () => void };
  /** Disables Next while the confirmed call is being opened. */
  busy?: boolean;
  /** Messages shown under the actions (media or launch errors). */
  children?: ReactNode;
}) {
  const copy = CALL_COPY[callNumber];
  const [confirmOpen, setConfirmOpen] = useState(false);
  const soundCheck = useSoundCheck(briefing?.playing);
  return (
    <section aria-labelledby={`${id}-landing-title`} className="rounded-xl border border-border bg-card p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">{callNumber === 0 ? "Practice · unscored" : "Assessed call"}</p>
      <h2 ref={headingRef} tabIndex={-1} id={`${id}-landing-title`} className="mt-1 text-2xl font-semibold tracking-tight focus:outline-none">
        {copy.title}
      </h2>
      <p className="mt-3 max-w-3xl text-base leading-7">{copy.intro}</p>
      <div className="mt-5 max-w-3xl space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-5 text-sm leading-6">
        {LANDING_STEPS.map((step) => (
          <p key={step.lead}>
            <strong>{step.lead}</strong> {step.text}
          </p>
        ))}
      </div>
      <p className="mt-8 border-t border-border pt-6 text-base font-semibold">{copy.prompt}</p>
      <p role="status" className="mt-1 text-sm text-muted-foreground">
        {briefing?.playing ? "Listening to instructions…" : copy.ready}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="button" className="min-h-11 px-6" disabled={busy} onClick={() => setConfirmOpen(true)}>
          Next
        </Button>
        {briefing ? (
          <Button type="button" variant="outline" className="min-h-11" onClick={briefing.toggle}>
            {briefing.playing ? "Pause instructions" : "Listen to instructions"}
          </Button>
        ) : null}
        {soundCheck.button}
      </div>
      {soundCheck.status}
      {children}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.confirm}</AlertDialogTitle>
            <AlertDialogDescription>{CONFIRM_DESCRIPTION}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back to previous page</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirm}>Yes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
