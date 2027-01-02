"use client";

import { useEffect, useId, useState } from "react";
import { ExternalLink } from "lucide-react";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { interviewRequest, InterviewRequestError, messageFrom } from "@/lib/interviews/client";
import { cn } from "@/lib/utils";
import type { InterviewDetails, InterviewMethod, InterviewRoomRecord } from "@/types/interview.types";

/** The Teams link, which one of the assessors makes and pastes in. */
function TeamsLink({
  interviewId,
  link,
  locked,
  onSaved,
}: {
  interviewId: string;
  link: string | undefined;
  /** The interview is over, so it can't change. */
  locked: boolean;
  onSaved: (link: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const joinUrl = draft.trim();
      await interviewRequest(`/assessor/interviews/${interviewId}/join-url`, { method: "PUT", body: { joinUrl } });
      onSaved(joinUrl);
      setDraft("");
      setChanging(false);
    } catch (problem) {
      setError(
        problem instanceof InterviewRequestError && problem.status === 400
          ? "That isn't a Microsoft Teams meeting link. It starts with https://teams.microsoft.com or https://teams.live.com."
          : messageFrom(problem),
      );
    } finally {
      setBusy(false);
    }
  };

  if (link && !changing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" className="h-11 sm:h-9">
          <a href={link} target="_blank" rel="noreferrer">
            Open the Teams meeting
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </Button>
        {locked ? null : (
          <Button type="button" variant="ghost" className="h-11 sm:h-9" onClick={() => setChanging(true)}>
            Change the link
          </Button>
        )}
      </div>
    );
  }
  if (locked) return null;
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="ctrl-field min-w-0 flex-1">
        <Label htmlFor={id}>Teams meeting link</Label>
        <Input
          id={id}
          type="url"
          placeholder=" "
          required
          autoComplete="off"
          aria-describedby={`${id}-help`}
          className={cn(portalInputClass, "h-11 text-foreground")}
          value={draft}
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
        />
        </div>
        <Button type="submit" className="h-11 shrink-0" disabled={busy || !draft.trim()}>
          {busy ? "Saving…" : "Save link"}
        </Button>
        {link ? (
          <Button type="button" variant="ghost" className="h-11 shrink-0" disabled={busy} onClick={() => setChanging(false)}>
            Cancel
          </Button>
        ) : null}
      </div>
      <p id={`${id}-help`} className="text-[0.9375rem] text-muted-foreground">
        Create the meeting in Teams for this time, then paste its link here. The candidate sees it too.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** What the candidate needs, and where or how to hold the interview. */
export function InterviewPlan({
  interviewId,
  method,
  details,
  locked = false,
  onLink,
}: {
  interviewId: string;
  method: InterviewMethod;
  details: InterviewDetails;
  locked?: boolean;
  onLink: (link: string) => void;
}) {
  return (
    <div className="space-y-5 text-[0.9375rem]">
      {details.adjustment ? (
        <div className="rounded-xl border border-[hsl(var(--brief-callout-border))] bg-[hsl(var(--brief-callout))] px-4 py-3">
          <p className="font-semibold">Adjustment needed</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words">{details.adjustment}</p>
        </div>
      ) : null}
      {method === "teams" ? <TeamsLink interviewId={interviewId} link={details.joinUrl} locked={locked} onSaved={onLink} /> : null}
      {method === "face_to_face" ? (
        <div>
          <p className="font-semibold">Where</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words">{details.address ?? "Ask the hiring manager"}</p>
        </div>
      ) : null}
      {method === "phone" ? (
        <div>
          <p className="font-semibold">Their number</p>
          {details.phone ? (
            <a href={`tel:${details.phone.replace(/[^\d+]/g, "")}`} className="mt-0.5 inline-block font-medium text-primary hover:underline">
              {details.phone}
            </a>
          ) : (
            <p className="mt-0.5">Ask the hiring manager</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** The same, loaded when it's opened from the list of interviews. */
export function InterviewPlanDetails({ interviewId }: { interviewId: string }) {
  const [plan, setPlan] = useState<Pick<InterviewRoomRecord, "method" | "details"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    interviewRequest<InterviewRoomRecord>(`/assessor/interviews/${interviewId}`)
      .then((loaded) => current && setPlan(loaded))
      .catch((problem) => current && setError(messageFrom(problem)));
    return () => {
      current = false;
    };
  }, [interviewId]);

  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  }
  if (!plan) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the details…
      </p>
    );
  }
  return (
    <InterviewPlan
      interviewId={interviewId}
      {...plan}
      onLink={(joinUrl) => setPlan({ ...plan, details: { ...plan.details, joinUrl } })}
    />
  );
}
