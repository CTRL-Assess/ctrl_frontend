"use client";

import { useState } from "react";
import { ExternalLink, MapPin, Mic, Phone, PhoneOff, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { InterviewMethod, Stage2Interview } from "@/lib/assessor/stage2-fixtures";
import { cn } from "@/lib/utils";

const METHODS: { value: InterviewMethod; label: string }[] = [
  { value: "teams", label: "Microsoft Teams" },
  { value: "face_to_face", label: "Face to face" },
  { value: "phone", label: "Phone" },
];

/** What the assessors may see about the candidate during the interview. */
function CandidateDetails({ interview }: { interview: Stage2Interview }) {
  return (
    <div className="space-y-5 p-4 text-sm sm:p-5">
      <section>
        <h2 className="font-semibold">Adjustment needed</h2>
        <p className={cn("mt-1.5 rounded-md border p-3", interview.adjustment ? "border-warning/45 bg-warning/10" : "border-border bg-card text-muted-foreground")}>
          {interview.adjustment ?? "None asked for"}
        </p>
      </section>
      <section>
        <h2 className="font-semibold">Assessment results</h2>
        <dl className="mt-1.5 divide-y divide-border rounded-md border border-border bg-card">
          {[{ title: "Overall", score: interview.report.overall }, ...interview.report.assessments].map(({ title, score }, index) => (
            <div key={title} className={cn("flex items-center justify-between px-3 py-2.5", index === 0 && "font-semibold")}>
              <dt>{title}</dt>
              <dd className="tabular-nums">{score}%</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">The interview is scored separately and doesn&apos;t change these results.</p>
      </section>
    </div>
  );
}

/** The video here is simulated; the production portal joins the Teams meeting. */
function VideoCall({ interview }: { interview: Stage2Interview }) {
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [left, setLeft] = useState(false);
  const control = "grid h-11 w-11 place-items-center rounded-md bg-white/10 hover:bg-white/20";
  return (
    <div className="flex h-full min-h-0 flex-col bg-[#1b1d27] pt-4 text-white">
      <div className="relative mx-4 min-h-0 flex-1 overflow-hidden rounded-lg bg-black">
        {left ? (
          <div className="grid h-full place-content-center justify-items-center gap-3 p-4 text-center">
            <p className="text-sm">You&apos;ve left the call. The form is still open.</p>
            <Button type="button" variant="secondary" onClick={() => setLeft(false)}>Rejoin the call</Button>
          </div>
        ) : (
          <>
            <div className="grid h-full place-items-center">
              <span className="grid h-28 w-28 place-items-center rounded-full bg-primary text-3xl font-semibold text-primary-foreground">{interview.candidate.initials}</span>
            </div>
            <span className="absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 text-xs font-medium">{interview.candidate.name}</span>
            <div className="absolute bottom-3 right-3 grid h-20 w-32 place-items-center rounded-md border border-white/10 bg-[#2b2d3a] text-xs text-white/80">
              {cameraOff ? "Camera off" : "You"}
            </div>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-3">
        {left ? null : (
          <>
            <button type="button" aria-pressed={muted} onClick={() => setMuted((value) => !value)} className={cn(control, muted && "bg-white/25")} aria-label={muted ? "Unmute" : "Mute"}>
              <Mic className="h-5 w-5" aria-hidden="true" />
            </button>
            <button type="button" aria-pressed={cameraOff} onClick={() => setCameraOff((value) => !value)} className={cn(control, cameraOff && "bg-white/25")} aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}>
              <Video className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}
        <a href={interview.teamsJoinUrl} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-md bg-white/10 px-3 text-sm hover:bg-white/20">
          <ExternalLink className="h-4 w-4" aria-hidden="true" />Opens in Microsoft Teams
        </a>
        {left ? null : (
          <button type="button" onClick={() => setLeft(true)} className="flex h-11 items-center gap-2 rounded-md bg-red-600 px-4 text-sm font-semibold hover:bg-red-700">
            <PhoneOff className="h-4 w-4" aria-hidden="true" />Leave call
          </button>
        )}
      </div>
      <p className="px-4 pb-3 text-center text-xs text-white/70">Prototype: simulated video.</p>
    </div>
  );
}

/** Left half: the call, or where to meet, with the candidate's details. */
export function CallPane({
  interview,
  method,
  finished,
  onMethodChange,
}: {
  interview: Stage2Interview;
  method: InterviewMethod;
  finished: boolean;
  onMethodChange: (method: InterviewMethod) => void;
}) {
  const showCall = method === "teams" && !finished;
  return (
    <section aria-label="Call and candidate" className="flex min-h-0 min-w-0 flex-col bg-muted/25">
      <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-card px-4 py-2">
        <label htmlFor="interview-method" className="text-sm font-medium">Interview by</label>
        <Select value={method} onValueChange={(value) => onMethodChange(value as InterviewMethod)} disabled={finished}>
          <SelectTrigger id="interview-method" className="h-9 w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            {METHODS.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
        {method === "face_to_face" ? (
          <p className="flex items-center gap-1.5 text-sm"><MapPin className="h-4 w-4 text-primary" aria-hidden="true" />{interview.location}</p>
        ) : null}
        {method === "phone" ? (
          <a href={`tel:${interview.candidate.phone.replace(/\s/g, "")}`} className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
            <Phone className="h-4 w-4" aria-hidden="true" />{interview.candidate.phone}
          </a>
        ) : null}
      </div>
      {showCall ? (
        <Tabs defaultValue="call" className="flex min-h-0 flex-1 flex-col">
          <TabsList className="mx-4 my-2 self-start">
            <TabsTrigger value="call">Call</TabsTrigger>
            <TabsTrigger value="candidate">Candidate details</TabsTrigger>
          </TabsList>
          {/* Kept on the page while hidden, so reading the details never drops the call. */}
          <TabsContent value="call" forceMount className="mt-0 min-h-0 flex-1 data-[state=inactive]:hidden">
            <VideoCall interview={interview} />
          </TabsContent>
          <TabsContent value="candidate" className="mt-0 min-h-0 flex-1 overflow-y-auto">
            <CandidateDetails interview={interview} />
          </TabsContent>
        </Tabs>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto"><CandidateDetails interview={interview} /></div>
      )}
    </section>
  );
}
