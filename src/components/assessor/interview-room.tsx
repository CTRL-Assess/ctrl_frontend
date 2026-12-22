"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, CircleMinus, CirclePlus, ExternalLink, Mic, PhoneOff, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { getArea, questionsFor, type Stage2Interview } from "@/lib/assessor/stage2-fixtures";
import { assessorPaths } from "@/lib/assessor-nav";
import { cn } from "@/lib/utils";
import { useInterviewRecord } from "./use-interview-record";

/**
 * Left half: the Teams meeting with the candidate. In this prototype the
 * video is a still image; the production portal joins the Teams meeting.
 */
function TeamsPane({ interview }: { interview: Stage2Interview }) {
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const control = "grid h-11 w-11 place-items-center rounded-md bg-white/10 hover:bg-white/20";
  return (
    <section aria-label="Video call with the candidate" className="flex min-h-0 flex-col bg-[#1b1d27] text-white">
      <p className="flex items-center gap-2 px-4 py-3 text-xs font-medium">
        <span className="grid h-6 w-6 place-items-center rounded bg-[#5b5fc7] text-[11px] font-bold" aria-hidden="true">T</span>
        Microsoft Teams
      </p>
      <div className="relative mx-4 min-h-0 flex-1 overflow-hidden rounded-lg bg-black">
        {interview.candidate.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={interview.candidate.photo} alt={`${interview.candidate.name}, candidate video`} className="h-full w-full object-cover" style={{ objectPosition: "50% 35%" }} />
        ) : (
          <div className="grid h-full place-items-center">
            <span className="grid h-28 w-28 place-items-center rounded-full bg-[#5b5fc7] text-3xl font-semibold">{interview.candidate.initials}</span>
          </div>
        )}
        <span className="absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 text-xs font-medium">{interview.candidate.name}</span>
        <div className="absolute bottom-3 right-3 grid h-20 w-32 place-items-center rounded-md border border-white/10 bg-[#2b2d3a] text-xs text-white/80">
          {cameraOff ? "Camera off" : "You"}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 px-4 py-3">
        <button type="button" aria-pressed={muted} onClick={() => setMuted((value) => !value)} className={cn(control, muted && "bg-white/25")} aria-label={muted ? "Unmute" : "Mute"}>
          <Mic className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" aria-pressed={cameraOff} onClick={() => setCameraOff((value) => !value)} className={cn(control, cameraOff && "bg-white/25")} aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}>
          <Video className="h-5 w-5" aria-hidden="true" />
        </button>
        <a href={interview.teamsJoinUrl} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2 rounded-md bg-white/10 px-3 text-sm hover:bg-white/20">
          <ExternalLink className="h-4 w-4" aria-hidden="true" />Open in Teams
        </a>
        <Link href={assessorPaths.interviews} className="flex h-11 items-center gap-2 rounded-md bg-red-600 px-4 text-sm font-semibold hover:bg-red-700">
          <PhoneOff className="h-4 w-4" aria-hidden="true" />Leave
        </Link>
      </div>
      <p className="px-4 pb-3 text-center text-[11px] text-white/50">Prototype: simulated video.</p>
    </section>
  );
}

export function InterviewRoom({ interview }: { interview: Stage2Interview }) {
  const questions = questionsFor(interview);
  const { record, update } = useInterviewRecord(interview);
  const index = Math.min(record.currentQuestion, questions.length - 1);
  const question = questions[index];
  const area = getArea(question.areaId);
  const go = (next: number) => update(() => ({ currentQuestion: next }));

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <header className="flex min-h-14 items-center gap-4 border-b border-border bg-card px-4">
        <Link href={assessorPaths.interviews} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />Interviews
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-primary">Stage 2 interview · {interview.role}</p>
          <p className="truncate text-sm font-semibold">{interview.candidate.name}</p>
        </div>
        <Button asChild className="min-h-9"><Link href={assessorPaths.interviews}>End interview</Link></Button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-2">
        <TeamsPane interview={interview} />

        <section aria-label="Interview questions and notes" className="flex min-h-0 flex-col border-l border-border">
          <nav aria-label="Questions" className="border-b border-border bg-muted/25 px-4 py-3">
            <ol className="flex gap-2">
              {questions.map((item, itemIndex) => {
                const current = itemIndex === index;
                return (
                  <li key={item.id} className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => go(itemIndex)}
                      aria-current={current ? "step" : undefined}
                      className={cn(
                        "w-full rounded-md border px-2.5 py-2 text-left transition-colors",
                        current ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted/40",
                      )}
                    >
                      <span className="block text-xs font-semibold">Q{itemIndex + 1}</span>
                      <span className={cn("block truncate text-[11px]", current ? "text-primary-foreground/85" : "text-muted-foreground")}>{getArea(item.areaId).title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            <div className="rounded-lg border border-primary/25 bg-primary/5 p-4">
              <p className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-sm bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground">{area.kind === "value" ? "Value" : "Competency"}</span>
                <span className="font-semibold">{area.title}</span>
              </p>
              <h2 className="mt-2 text-lg font-semibold leading-snug">Q{index + 1}. {question.text}</h2>
            </div>

            <div className="grid gap-3 xl:grid-cols-2">
              {([
                { key: "positive", title: "Positive indicators", icon: CirclePlus, tone: "text-success", items: area.positive },
                { key: "negative", title: "Negative indicators", icon: CircleMinus, tone: "text-destructive", items: area.negative },
              ] as const).map(({ key, title, icon: Icon, tone, items }) => (
                <fieldset key={key} className="rounded-lg border border-border bg-card p-3">
                  <legend className="sr-only">{title}</legend>
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Icon className={cn("h-4 w-4", tone)} aria-hidden="true" />{title}</p>
                  <ul className="space-y-1.5">
                    {items.map((indicator) => (
                      <li key={indicator.id}>
                        <label className="flex cursor-pointer items-start gap-2.5 rounded-md p-1.5 text-sm leading-5 hover:bg-muted/40">
                          <Checkbox
                            checked={Boolean(record.ticks[indicator.id])}
                            onCheckedChange={(checked) => update((current) => ({ ticks: { ...current.ticks, [indicator.id]: checked === true } }))}
                            className={cn("mt-0.5", key === "negative" && "border-destructive data-[state=checked]:bg-destructive data-[state=checked]:text-destructive-foreground")}
                          />
                          <span>{indicator.text}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              ))}
            </div>

            <div>
              <label htmlFor={`notes-${question.id}`} className="text-sm font-semibold">Notes</label>
              <Textarea
                id={`notes-${question.id}`}
                value={record.notes[question.id] ?? ""}
                onChange={(event) => update((current) => ({ notes: { ...current.notes, [question.id]: event.target.value } }))}
                className="mt-1.5 min-h-[160px] text-sm leading-6"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border bg-card px-4 py-3">
            <Button type="button" variant="outline" className="min-h-10" disabled={index === 0} onClick={() => go(index - 1)}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />Previous question
            </Button>
            <span className="text-xs tabular-nums text-muted-foreground">Question {index + 1} of {questions.length}</span>
            <Button type="button" className="min-h-10" disabled={index === questions.length - 1} onClick={() => go(index + 1)}>
              Next question<ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
