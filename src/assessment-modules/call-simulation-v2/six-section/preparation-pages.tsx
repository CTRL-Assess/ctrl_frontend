"use client";

import { useState, type RefObject } from "react";
import { Headphones, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MediaReference } from "../../types";
import { EXAMPLE_TRANSCRIPT } from "./copy";
import type { SixSectionPractice } from "./model";
import { useSoundCheck } from "./sound-check";

/**
 * Welcome and Instructions, the first two pages of Call Simulation. The
 * wording follows the CTRL handover (index.html#welcome / #instructions and
 * onboarding.mjs) word for word; do not reword without written approval.
 */

type HeadingRef = RefObject<HTMLHeadingElement>;

/** Pauses every other audio or video on the page, so only one plays at a time. */
function pauseOthers(element: HTMLMediaElement) {
  document.querySelectorAll<HTMLMediaElement>("audio, video").forEach((other) => {
    if (other !== element) other.pause();
  });
}

const SKILLS = [
  { title: "Listening", text: "Picking out the important facts and following what the caller says." },
  { title: "Recording details", text: "Recording all relevant details clearly and accurately while the call is playing." },
  { title: "Using the log", text: "Finding the right section and putting information in the correct fields." },
] as const;

export function CallSimulationWelcome({ headingRef, onNext }: { headingRef: HeadingRef; onNext: () => void }) {
  return (
    <section aria-labelledby="welcome-title" className="rounded-xl border border-border bg-card p-6 sm:p-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(250px,360px)] lg:items-start">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">CTRL call simulation</p>
          <h2 ref={headingRef} tabIndex={-1} id="welcome-title" className="mt-1 text-2xl font-semibold tracking-tight focus:outline-none">
            Welcome to the assessment
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-7">
            You will listen to fictional police calls and enter the important details in an incident log.
          </p>
          <p className="mt-3 max-w-2xl text-base leading-7">
            You do not need policing experience. The calls give you the information you need.
          </p>
        </div>
        <aside aria-label="Your assessment" className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-5 text-sm leading-6">
          <h3 className="text-base font-semibold">One practice. Two assessed calls.</h3>
          <p>The practice call helps you get used to the log. It does not count towards your score.</p>
          <p>
            Each call lasts about <strong>4–6 minutes</strong>. You then have <strong>one minute</strong> to check your entries.
          </p>
          <p>There is no time limit on these pages or the walkthrough.</p>
        </aside>
      </div>
      <h3 className="mt-8 border-t border-border pt-6 text-base font-semibold">What we are looking at</h3>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {SKILLS.map((skill) => (
          <article key={skill.title} className="rounded-lg border border-border bg-muted/30 p-4">
            <h4 className="text-sm font-semibold">{skill.title}</h4>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{skill.text}</p>
          </article>
        ))}
      </div>
      <div className="mt-8 border-t border-border pt-6">
        <Button type="button" className="min-h-11 px-6" onClick={onNext}>Next: instructions</Button>
      </div>
    </section>
  );
}

export function CallSimulationInstructions({
  headingRef,
  practice,
  media,
  onBack,
  onNext,
}: {
  headingRef: HeadingRef;
  practice: SixSectionPractice;
  media: Record<string, MediaReference>;
  onBack: () => void;
  onNext: () => void;
}) {
  const audioUrl = practice.instructions.mediaId ? media[practice.instructions.mediaId]?.url : undefined;
  const videoUrl = practice.instructions.videoMediaId ? media[practice.instructions.videoMediaId]?.url : undefined;
  const transcript = practice.instructions.transcript?.length ? practice.instructions.transcript : videoUrl ? EXAMPLE_TRANSCRIPT : [];
  const soundCheck = useSoundCheck();
  const [audioFailed, setAudioFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const audioStatus = !audioUrl
    ? "Spoken instructions are being prepared. You can read the full instructions below."
    : audioFailed
      ? "The recording could not load. The full written instructions are available below."
      : "The same instructions are read aloud. You can pause or replay them.";

  return (
    <section aria-labelledby="instructions-title" className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">Before you start</p>
        <h2 ref={headingRef} tabIndex={-1} id="instructions-title" className="mt-1 text-2xl font-semibold tracking-tight focus:outline-none">Instructions</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Read the instructions below, listen to them, or watch the example. Take your time. Nothing on this page is scored.
        </p>
        <div className="mt-5 flex flex-col gap-3 rounded-lg border border-primary/25 bg-primary/5 p-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="flex shrink-0 items-center gap-3 sm:w-64">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground" aria-hidden="true">
              <Headphones className="h-5 w-5" />
            </span>
            <h3 className="text-sm font-semibold">Listen to the instructions</h3>
          </div>
          <div className="min-w-0 flex-1">
            {audioUrl && !audioFailed ? (
              <audio
                className="w-full"
                controls
                preload="metadata"
                src={audioUrl}
                aria-label="Spoken assessment instructions"
                onPlay={(event) => pauseOthers(event.currentTarget)}
                onError={() => setAudioFailed(true)}
              />
            ) : null}
            <p role="status" className="mt-1 text-xs text-muted-foreground">{audioStatus}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {practice.instructions.sections.map((section) => (
          <article key={section.title} className="rounded-lg border border-border bg-card p-5">
            <h3 className="text-base font-semibold">{section.title}</h3>
            {section.text.split(/\n\s*\n/).map((paragraph) => (
              <p key={paragraph} className="mt-2 text-sm leading-6 text-muted-foreground">{paragraph.trim()}</p>
            ))}
          </article>
        ))}
      </div>

      {videoUrl || transcript.length ? (
        <section aria-labelledby="visual-guide-title" className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary" aria-hidden="true">
                <PlayCircle className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">A short worked example</p>
                <h3 id="visual-guide-title" className="mt-1 text-base font-semibold">Watch details go into the log</h3>
                <p className="mt-1 text-sm text-muted-foreground">A fictional call and a small example log. These are not answers to your assessed calls.</p>
              </div>
            </div>
            <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Example only</span>
          </div>
          {videoUrl && !videoFailed ? (
            <video
              className="mt-4 aspect-video w-full rounded-lg bg-black shadow-sm"
              controls
              playsInline
              preload="metadata"
              src={videoUrl}
              aria-label="Mock call and incident log demonstration"
              onPlay={(event) => pauseOthers(event.currentTarget)}
              onError={() => setVideoFailed(true)}
            />
          ) : null}
          {transcript.length ? (
            <details className="mt-4 rounded-lg border border-border p-4">
              <summary className="cursor-pointer text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                Read the example transcript
              </summary>
              <div className="mt-3 space-y-2 text-sm leading-6">
                {transcript.map((turn, index) => (
                  <p key={index}>
                    <strong>{turn.role}: </strong>
                    {turn.text}
                  </p>
                ))}
              </div>
            </details>
          ) : null}
        </section>
      ) : null}

      <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <p className="text-sm">Next, you can explore the log yourself before the practice call.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={onBack}>Back to welcome</Button>
          {soundCheck.button}
          <Button type="button" className="min-h-11 px-6" onClick={onNext}>Next: explore the incident log</Button>
        </div>
        {soundCheck.status}
      </div>
    </section>
  );
}
