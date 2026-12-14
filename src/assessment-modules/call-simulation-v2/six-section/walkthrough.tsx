"use client";

import { useEffect, useRef, useState } from "react";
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
        <SectionNav groups={groups} active={active} onSelect={setActive} label="Incident log sections" />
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
export function SixSectionInstructionMedia({
  practice,
  media,
}: {
  practice: SixSectionPractice;
  media: Record<string, MediaReference>;
}) {
  const audioUrl = practice.instructions.mediaId ? media[practice.instructions.mediaId]?.url : undefined;
  const videoUrl = practice.instructions.videoMediaId ? media[practice.instructions.videoMediaId]?.url : undefined;
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  if (!audioUrl && !videoUrl) return null;
  return (
    <div className="grid gap-4 px-5 pb-5 lg:grid-cols-2">
      {audioUrl ? (
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-sm font-semibold">Spoken instructions</h3>
          <p className="mt-1 text-xs text-muted-foreground">Optional. You can pause or replay these at any time.</p>
          <audio
            ref={audioRef}
            className="mt-3 w-full"
            controls
            preload="none"
            src={audioUrl}
            onPlay={() => videoRef.current?.pause()}
          />
        </div>
      ) : null}
      {videoUrl ? (
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-sm font-semibold">Example: recording a call</h3>
          <p className="mt-1 text-xs text-muted-foreground">A fictional example, separate from the practice and assessed calls.</p>
          <video
            ref={videoRef}
            className="mt-3 w-full rounded-md"
            controls
            preload="none"
            src={videoUrl}
            onPlay={() => audioRef.current?.pause()}
          />
        </div>
      ) : null}
    </div>
  );
}
