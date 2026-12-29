"use client";

import { useEffect, useId, useState } from "react";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { interviewRequest } from "@/lib/interviews/client";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import { cn } from "@/lib/utils";
import type { InterviewMethod, InterviewSettings, ManagerInterview } from "@/types/interview.types";
import { CampaignInterviewLink } from "./campaign-interview-link";
import { SecondInterviewQuestions, type SecondQuestions } from "./second-interview-questions";
import { useInterviewChange } from "./use-interview-change";

const METHODS = Object.keys(INTERVIEW_METHODS) as InterviewMethod[];

/** Whether a campaign is ready for interviews. Null until it's known. */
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

/** How the interview is held and what the candidate needs, then the email to book. */
export function SendToInterview({
  assignmentId,
  campaignId,
  candidateName,
  previous,
  second,
  onChange,
  onClose,
}: {
  assignmentId: string;
  campaignId: string;
  candidateName: string;
  /** Their last interview, to start from what was agreed then. */
  previous: ManagerInterview | null;
  /** They have a result already, so they can be asked something else. */
  second: boolean;
  /** Loads their page again. */
  onChange: () => void;
  onClose: () => void;
}) {
  const [method, setMethod] = useState<InterviewMethod>(previous?.method ?? "teams");
  const [address, setAddress] = useState(previous?.details.address ?? "");
  const [adjustment, setAdjustment] = useState(previous?.details.adjustment ?? "");
  const [questions, setQuestions] = useState<SecondQuestions>(null);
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
            ...(questions ? { questions } : {}),
          },
        }).then((sent) => sent && onClose());
      }}
    >
      <div>
        <h3 id={`${id}-title`} className="text-base font-semibold">
          Send {candidateName} to interview
        </h3>
        <p className="mt-1 text-muted-foreground">
          We&apos;ll email them to choose a time.
          {settings ? ` Interviews are ${settings.minutes} minutes.` : ""}
          {settings?.freeTimes ? ` There ${settings.freeTimes === 1 ? "is 1 free time" : `are ${settings.freeTimes} free times`} to choose from.` : ""}
        </p>
      </div>
      {settings?.questionsChosen === false ? (
        <PortalAlert tone="warning">
          This campaign has no interview questions yet.{" "}
          <CampaignInterviewLink campaignId={campaignId} to="interview-questions">Choose them</CampaignInterviewLink> before you send anyone.
        </PortalAlert>
      ) : null}
      {settings?.freeTimes === 0 ? (
        <PortalAlert tone="warning">
          There are no free times to choose from. <CampaignInterviewLink campaignId={campaignId} to="interview-times">Add some to the campaign</CampaignInterviewLink>, or ask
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
        <div className="ctrl-field">
          <Label htmlFor={`${id}-address`}>Address</Label>
          <Textarea
            id={`${id}-address`}
            placeholder=" "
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
      {second ? <SecondInterviewQuestions campaignId={campaignId} candidateName={candidateName} start={null} onChange={setQuestions} /> : null}
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={busy || settings?.questionsChosen === false || questions === "unfinished" || (method === "face_to_face" && !address.trim())}>
          {busy ? "Sending…" : "Send to interview"}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
