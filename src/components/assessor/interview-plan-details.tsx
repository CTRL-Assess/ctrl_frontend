"use client";

import { useEffect, useId, useState } from "react";
import { ExternalLink } from "lucide-react";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { interviewRequest, messageFrom } from "@/lib/interviews/client";
import { cn } from "@/lib/utils";
import type { InterviewPlan } from "@/types/interview.types";

/** The Teams link, which one of the assessors makes and pastes in. */
function TeamsLink({ interviewId, saved }: { interviewId: string; saved: string | undefined }) {
  const [link, setLink] = useState(saved);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(!saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const joinUrl = draft.trim();
      await interviewRequest(`/assessor/interviews/${interviewId}/join-url`, { method: "PUT", body: { joinUrl } });
      setLink(joinUrl);
      setDraft("");
      setEditing(false);
    } catch (problem) {
      setError(
        (problem as { status?: number }).status === 400
          ? "That isn't a Microsoft Teams meeting link. It starts with https://teams.microsoft.com or https://teams.live.com."
          : messageFrom(problem),
      );
    } finally {
      setBusy(false);
    }
  };

  if (!editing && link) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" className="h-11 sm:h-9">
          <a href={link} target="_blank" rel="noreferrer">
            Open the Teams meeting
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </Button>
        <Button type="button" variant="ghost" className="h-11 sm:h-9" onClick={() => setEditing(true)}>
          Change the link
        </Button>
      </div>
    );
  }
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Label htmlFor={id}>Teams meeting link</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={id}
          type="url"
          required
          autoComplete="off"
          aria-describedby={`${id}-help`}
          className={cn(portalInputClass, "h-11 text-foreground sm:max-w-md")}
          value={draft}
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" className="h-11 shrink-0" disabled={busy || !draft.trim()}>
          {busy ? "Saving…" : "Save link"}
        </Button>
        {link ? (
          <Button type="button" variant="ghost" className="h-11 shrink-0" disabled={busy} onClick={() => setEditing(false)}>
            Cancel
          </Button>
        ) : null}
      </div>
      <p id={`${id}-help`} className="text-sm text-muted-foreground">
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

/** Where or how to hold an interview, for the people conducting it. */
export function InterviewPlanDetails({ interviewId }: { interviewId: string }) {
  const [plan, setPlan] = useState<InterviewPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    interviewRequest<InterviewPlan>(`/assessor/interviews/${interviewId}`)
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
  const { method, details } = plan;
  return (
    <div className="space-y-4 text-sm">
      {details.adjustment ? (
        <div className="rounded-md border border-warning/45 bg-warning/10 p-3">
          <p className="font-semibold">Adjustment needed</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words">{details.adjustment}</p>
        </div>
      ) : null}
      {method === "teams" ? <TeamsLink interviewId={interviewId} saved={details.joinUrl} /> : null}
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
