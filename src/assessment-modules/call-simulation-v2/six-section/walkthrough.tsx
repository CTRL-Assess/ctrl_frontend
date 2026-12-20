"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import type { MediaReference } from "../../types";
import { LogField, SectionNav } from "./incident-log";
import { SECTION_ACCENTS, type SixSectionPractice } from "./model";

/**
 * Explore the incident log: choose a section, read or listen to its guidance
 * and try the boxes. Entries stay in this walkthrough only; they are never
 * saved, marked or carried into practice. No time limit. "Next section"
 * becomes "Continue to practice welcome" on the last section; "Finish
 * walkthrough" leaves at any point. Neither starts any audio.
 */
export function SixSectionWalkthrough({
  practice,
  media,
  headingRef,
  onFinish,
}: {
  practice: SixSectionPractice;
  media: Record<string, MediaReference>;
  headingRef?: RefObject<HTMLHeadingElement>;
  onFinish: () => void;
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
  const last = active === groups.length - 1;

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
  const finish = () => {
    audioRef.current?.pause();
    onFinish();
  };

  return (
    <section aria-labelledby="walkthrough-title" className="rounded-xl border border-border bg-card p-6 sm:p-8">
      <audio ref={audioRef} preload="none" />
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">Try the log · no time limit</p>
      <h2 ref={headingRef} tabIndex={-1} id="walkthrough-title" className="mt-1 text-2xl font-semibold tracking-tight focus:outline-none">Get to know the log</h2>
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
            <h3 id="walkthrough-active-title" className="text-lg font-semibold">
              {active + 1}. {group.title}
            </h3>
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
          <h3 className="mt-2 text-lg font-semibold">{group.title}</h3>
          <p className="mt-3 text-sm leading-7" aria-live="polite">{guidance?.text}</p>
          <div className="mt-4 border-t border-border pt-4">
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="assessment-checkbox"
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
            <Button type="button" className="min-h-11" onClick={() => (last ? finish() : setActive(active + 1))}>
              {last ? "Continue to practice welcome" : "Next section"}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={finish}>Finish walkthrough</Button>
          </div>
        </aside>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Walkthrough only · choose a heading to bring that part into focus.</p>
    </section>
  );
}
