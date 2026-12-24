"use client";

import { useId, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isPhoneNumber, NOT_A_PHONE_NUMBER } from "@/lib/interviews/candidate";
import { INTERVIEW_METHODS } from "@/lib/interviews/methods";
import type { CandidateInterview } from "@/types/interview.types";
import { PhoneField } from "./phone-field";
import { useInterviewStep } from "./use-interview-step";

function Phone({ interview }: { interview: CandidateInterview }) {
  const { phone, startsAt } = interview;
  const [changing, setChanging] = useState(false);
  const [number, setNumber] = useState(phone ?? "");
  const { busy, error, setError, send } = useInterviewStep(interview.id);
  const id = useId();

  if (phone && !changing) {
    return (
      <>
        <p>
          They&apos;ll call you on <span className="font-medium">{phone}</span>.
        </p>
        <Button variant="outline" className="mt-3 min-h-11" onClick={() => setChanging(true)}>
          Change number
        </Button>
      </>
    );
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isPhoneNumber(number)) return setError(NOT_A_PHONE_NUMBER);
        // Booking the same time again only changes the number.
        void send("booking", { method: "PUT", body: { startsAt, phone: number.trim() } }).then((saved) => saved && setChanging(false));
      }}
    >
      <PhoneField id={`${id}-phone`} value={number} disabled={busy} onChange={setNumber} />
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="min-h-11" disabled={busy}>
        {busy ? "Saving…" : "Save number"}
      </Button>
    </form>
  );
}

/** Where to be, or how to join, for an interview they've booked. */
export function HowToJoin({ interview }: { interview: CandidateInterview }) {
  const { method, joinUrl, address } = interview;
  const { label, icon: Icon } = INTERVIEW_METHODS[method];
  return (
    <div className="text-sm">
      <h3 className="mb-1.5 flex items-center gap-2 text-base font-semibold">
        <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        {label}
      </h3>
      {method === "phone" ? <Phone interview={interview} /> : null}
      {method === "face_to_face" ? <p className="whitespace-pre-wrap break-words">{address ?? "The hiring team will tell you where to go."}</p> : null}
      {method === "teams" ? (
        joinUrl ? (
          <Button asChild className="mt-1 min-h-11">
            <a href={joinUrl} target="_blank" rel="noopener noreferrer">
              Join on Microsoft Teams
              <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </Button>
        ) : (
          <p>The link to join will be here before your interview.</p>
        )
      ) : null}
    </div>
  );
}
