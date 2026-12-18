"use client";

import { useEffect, useRef, useState } from "react";
import { Headphones, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MediaReference } from "../../types";
import { LogField, SectionNav } from "./incident-log";
import { SECTION_ACCENTS, type SixSectionPractice } from "./model";

/**
 * Explore the incident log: choose a section, read or listen to its guidance
 * and try the boxes. Entries stay in this walkthrough only; they are never
 * saved, marked or carried into practice. No time limit.
 */
export function SixSectionWalkthrough({
  practice,
  media,
}: {
  practice: SixSectionPractice;
  media: Record<string, MediaReference>;
}) {
  const groups = practice.groups;
  const sections = practice.walkthrough;
  const [active, setActive] = useState(0);
  const [entries, setEntries] = useState<Record<string, string>>({});
  const [spoken, setSpoken] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const group = groups[active]!;
  const guidance = sections.find((section) => section.title === group.title) ?? sections[active];
  const audioUrl = guidance?.mediaId ? media[guidance.mediaId]?.url : undefined;
  const accent = SECTION_ACCENTS[active % SECTION_ACCENTS.length]!;

  // Spoken guidance follows the chosen section, and stops when it changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    if (spoken && audioUrl) {
      audio.src = audioUrl;
      void audio.play().catch(() => undefined);
    }
  }, [active, spoken, audioUrl]);
  useEffect(() => () => audioRef.current?.pause(), []);

  return (
    <div className="rounded-xl border border-border bg-card p-5 sm:p-7">
      <audio ref={audioRef} preload="none" />
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">Try the log · no time limit</p>
      <h3 className="mt-1 text-xl font-semibold">Get to know the log</h3>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
        Choose a heading. Read or listen to the guidance, then try the boxes. Your entries here are not marked.
      </p>
      <div className="mt-6 grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
        <SectionNav groups={groups} active={active} onSelect={setActive} label="Walkthrough log sections" walkthrough />
        <div className="min-w-0 space-y-3">
          <section
            aria-labelledby="walkthrough-active-title"
            className={`rounded-lg border-2 border-l-[6px] border-primary bg-card p-5 sm:p-6 ${accent.border}`}
          >
            <h4 id="walkthrough-active-title" className="text-lg font-semibold">
              {active + 1}. {group.title}
            </h4>
            {guidance?.hint ? <p className="mt-1 text-sm text-muted-foreground">{guidance.hint}</p> : null}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {group.fields.map((field) => (
                <LogField
                  key={field.id}
                  field={field}
                  idPrefix="walkthrough"
                  value={entries[field.id] ?? ""}
                  disabled={false}
                  onChange={(value) => setEntries((current) => ({ ...current, [field.id]: value }))}
                />
              ))}
            </div>
          </section>
          <div aria-hidden="true" className="grid gap-3 sm:grid-cols-2">
            {groups.map((entry, index) =>
              index === active ? null : (
                <div
                  key={entry.title}
                  className={`pointer-events-none select-none rounded-md border border-l-4 border-border p-4 opacity-60 blur-[1.5px] ${SECTION_ACCENTS[index % SECTION_ACCENTS.length]!.border} ${SECTION_ACCENTS[index % SECTION_ACCENTS.length]!.soft}`}
                >
                  <p className="text-sm font-semibold">{index + 1}. {entry.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{sections.find((section) => section.title === entry.title)?.hint}</p>
                </div>
              ),
            )}
          </div>
        </div>
        <aside aria-label="Section guidance" className="self-start rounded-lg border border-primary/25 bg-primary/5 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Section {active + 1} of {groups.length}</p>
          <h4 className="mt-2 text-lg font-semibold">{group.title}</h4>
          <p className="mt-3 text-sm leading-7" aria-live="polite">{guidance?.text}</p>
          <div className="mt-4 border-t border-border pt-4">
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="h-5 w-5 accent-primary"
                checked={spoken}
                disabled={!audioUrl}
                onChange={(event) => setSpoken(event.target.checked)}
              />
              Spoken guidance
            </label>
            {spoken && audioUrl ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 min-h-10"
                onClick={() => {
                  const audio = audioRef.current;
                  if (!audio) return;
                  audio.currentTime = 0;
                  void audio.play().catch(() => undefined);
                }}
              >
                Replay guidance
              </Button>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">Spoken guidance is off. You can read each section at your own pace.</p>
            )}
          </div>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" className="min-h-11" disabled={active === 0} onClick={() => setActive(active - 1)}>Previous</Button>
            <Button type="button" className="min-h-11" disabled={active === groups.length - 1} onClick={() => setActive(active + 1)}>Next section</Button>
          </div>
        </aside>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Walkthrough only · choose a heading to bring that part into focus.</p>
    </div>
  );
}

/** Optional spoken instructions and the example video, beside the written guidance. */
/** Pauses every other audio or video on the page, so only one plays at a time. */
function pauseOthers(element: HTMLMediaElement) {
  document.querySelectorAll<HTMLMediaElement>("audio, video").forEach((other) => {
    if (other !== element) other.pause();
  });
}

/**
 * Spoken instructions sit full width above the written guidance ("top");
 * the example video sits full width and large below it ("bottom").
 */
export function SixSectionInstructionMedia({
  practice,
  media,
  placement,
}: {
  practice: SixSectionPractice;
  media: Record<string, MediaReference>;
  placement: "top" | "bottom";
}) {
  const audioUrl = practice.instructions.mediaId ? media[practice.instructions.mediaId]?.url : undefined;
  const videoUrl = practice.instructions.videoMediaId ? media[practice.instructions.videoMediaId]?.url : undefined;

  if (placement === "top") {
    if (!audioUrl) return null;
    return (
      <div className="px-5 pt-5 sm:px-6">
        <div className="flex flex-col gap-3 rounded-lg border border-primary/25 bg-primary/5 p-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="flex shrink-0 items-center gap-3 sm:w-72">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground" aria-hidden="true">
              <Headphones className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-semibold">Listen to these instructions</h3>
              <p className="text-xs text-muted-foreground">Optional. Pause or replay at any time.</p>
            </div>
          </div>
          <audio
            className="w-full"
            controls
            preload="none"
            src={audioUrl}
            aria-label="Spoken instructions"
            onPlay={(event) => pauseOthers(event.currentTarget)}
          />
        </div>
      </div>
    );
  }

  if (!videoUrl) return null;
  return (
    <section aria-labelledby="instruction-video-title" className="border-t border-border px-5 py-6 sm:px-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary" aria-hidden="true">
          <PlayCircle className="h-5 w-5" />
        </span>
        <div>
          <h3 id="instruction-video-title" className="text-base font-semibold">Example: recording a call</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">A fictional example of a call being logged, separate from the practice and assessed calls.</p>
        </div>
      </div>
      <video
        className="mt-4 aspect-video w-full rounded-lg bg-black shadow-sm"
        controls
        preload="metadata"
        src={videoUrl}
        onPlay={(event) => pauseOthers(event.currentTarget)}
      />
    </section>
  );
}
