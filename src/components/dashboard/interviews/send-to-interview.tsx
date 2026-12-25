"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { interviewRequest } from "@/lib/interviews/client";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import { cn } from "@/lib/utils";
import type { InterviewMethod, InterviewSettings, ManagerInterview } from "@/types/interview.types";
import { useInterviewChange } from "./use-interview-change";

const METHODS = Object.keys(INTERVIEW_METHODS) as InterviewMethod[];

/** Whether there's anything for a candidate to book. Null until it's known. */
export function useInterviewSettings(campaignId: string | null) {
  const [settings, setSettings] = useState<InterviewSettings | null>(null);
  useEffect(() => {
    if (!campaignId) return;
    let current = true;
    interviewRequest<InterviewSettings>(`/hiring-manager/campaigns/${encodeURIComponent(campaignId)}/interview-settings`)
      .then((loaded) => current && setSettings(loaded))
      // Only a hint, so they can carry on without it.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [campaignId]);
  return settings;
}

/** Where a hiring manager adds times to a campaign. */
export function InterviewTimesLink({ campaignId, children }: { campaignId: string; children: ReactNode }) {
  return (
    <Link href={`/hiring-manager-dashboard/campaigns/${encodeURIComponent(campaignId)}#interview-times`} className="underline underline-offset-2">
      {children}
    </Link>
  );
}

/** How the interview is held and what the candidate needs, then the email to book. */
export function SendToInterview({
  assignmentId,
  campaignId,
  candidateName,
  previous,
  onChange,
  onClose,
}: {
  assignmentId: string;
  campaignId: string;
  candidateName: string;
  /** Their last interview, to start from what was agreed then. */
  previous: ManagerInterview | null;
  /** Loads their page again. */
  onChange: () => void;
  onClose: () => void;
}) {
  const [method, setMethod] = useState<InterviewMethod>(previous?.method ?? "teams");
  const [address, setAddress] = useState(previous?.details.address ?? "");
  const [adjustment, setAdjustment] = useState(previous?.details.adjustment ?? "");
  const { busy, error, change } = useInterviewChange(assignmentId, onChange);
  const settings = useInterviewSettings(campaignId);
  const id = useId();

  return (
    <form
      aria-labelledby={`${id}-title`}
      className="space-y-4 rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        void change("", {
          method: "POST",
          body: {
            method,
            ...(method === "face_to_face" ? { address: address.trim() } : {}),
            ...(adjustment.trim() ? { adjustment: adjustment.trim() } : {}),
          },
        }).then((sent) => sent && onClose());
      }}
    >
      <div>
        <h3 id={`${id}-title`} className="text-base font-semibold">
          Send {candidateName} to interview
        </h3>
        <p className="mt-1 text-muted-foreground">
          They get an email asking them to choose a time.
          {settings ? ` Interviews are ${settings.minutes} minutes.` : ""}
          {settings?.freeTimes ? ` There ${settings.freeTimes === 1 ? "is 1 free time" : `are ${settings.freeTimes} free times`} to choose from.` : ""}
        </p>
      </div>
      {settings?.freeTimes === 0 ? (
        <PortalAlert tone="warning">
          There are no free times to choose from. <InterviewTimesLink campaignId={campaignId}>Add some to the campaign</InterviewTimesLink>, or ask
          the assessors to.
        </PortalAlert>
      ) : null}
      <div>
        <p id={`${id}-method`} className="font-semibold">
          How it&apos;s held
        </p>
        <RadioGroup
          aria-labelledby={`${id}-method`}
          value={method}
          disabled={busy}
          onValueChange={(value) => setMethod(value as InterviewMethod)}
          className="mt-2 flex flex-wrap gap-2"
        >
          {METHODS.map((value) => {
            const { label, icon: Icon } = INTERVIEW_METHODS[value];
            return (
              <label
                key={value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-md border bg-card px-3.5",
                  value === method ? "border-primary font-medium" : "border-border hover:bg-muted/40",
                )}
              >
                <RadioGroupItem value={value} />
                <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {label}
              </label>
            );
          })}
        </RadioGroup>
        <p className="mt-2 text-muted-foreground">
          {method === "teams"
            ? "One of the assessors adds the Teams link once it's booked."
            : method === "phone"
              ? "They're asked for their number when they book."
              : "They see the address when they book."}
        </p>
      </div>
      {method === "face_to_face" ? (
        <div>
          <Label htmlFor={`${id}-address`}>Address</Label>
          <Textarea
            id={`${id}-address`}
            required
            value={address}
            maxLength={500}
            disabled={busy}
            onChange={(event) => setAddress(event.target.value)}
            className="mt-1.5 min-h-[72px] bg-card text-sm leading-6"
          />
        </div>
      ) : null}
      <div>
        <Label htmlFor={`${id}-adjustment`}>Anything they need on the day (optional)</Label>
        <Textarea
          id={`${id}-adjustment`}
          value={adjustment}
          maxLength={1_000}
          disabled={busy}
          aria-describedby={`${id}-adjustment-help`}
          onChange={(event) => setAdjustment(event.target.value)}
          className="mt-1.5 min-h-[72px] bg-card text-sm leading-6"
        />
        <p id={`${id}-adjustment-help`} className="mt-1.5 text-muted-foreground">
          The assessors see this. Say what they need, such as extra time, but never why.
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={busy || (method === "face_to_face" && !address.trim())}>
          {busy ? "Sending…" : "Send to interview"}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
