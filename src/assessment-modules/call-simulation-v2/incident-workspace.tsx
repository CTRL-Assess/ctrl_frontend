"use client";

import { useMemo, useRef, useState, useEffect } from "react";
import { Check, Headphones, Play, Radio } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { MediaReference } from "../types";
import { useStageTimer } from "../shared/stage-timer";

export type CallField = {
  id: string;
  label: string;
  section: "caller" | "system" | "intelligence" | "incident";
  inputMode?: "text" | "tel";
  control?: "text" | "select" | "textarea";
  options?: string[];
};

export type CallScenario = {
  id: string;
  title: string;
  mediaId: string;
  context: string;
  fields: CallField[];
  /** 1.3.0+: recording length, used for the review clock. */
  audioDurationSeconds?: number;
  /** 1.3.0+: real-time review after the recording ends, then the record freezes. */
  reviewSeconds?: number;
};

export type FieldEdit = { at: number; value: string };

export type CallResponse = {
  scenarioId: string;
  fields: Record<string, string>;
  fieldTimings: Record<string, number>;
  /** 1.3.0+: per-field edit history on the attempt clock, folded and capped. */
  fieldEdits?: Record<string, FieldEdit[]>;
  elapsedSeconds?: number;
};

/** Keep the request well inside the API body limit. */
const INPUT_EDIT_LIMIT = 12;

/**
 * Case, spacing and punctuation changes keep their earlier time, so they are
 * folded into the previous entry. The server still decides what counts as
 * substantive; this only stops cosmetic keystrokes growing the history.
 */
function foldKey(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-GB").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function appendEdit(edits: readonly FieldEdit[], at: number, value: string, freeText: boolean): FieldEdit[] {
  const last = edits[edits.length - 1];
  if (last && foldKey(last.value) === foldKey(value)) {
    return [...edits.slice(0, -1), { at: last.at, value }];
  }
  // Any rewording of free text resets its time, so only the latest matters.
  if (freeText) return [{ at, value }];
  return [...edits, { at, value }].slice(-INPUT_EDIT_LIMIT);
}

const sectionMeta = [
  { id: "caller", label: "Caller" },
  { id: "system", label: "System" },
  { id: "intelligence", label: "Intelligence" },
  { id: "incident", label: "Incident" },
] as const;

export function IncidentWorkspace({
  scenario,
  media,
  value,
  onChange,
  onPlaybackChange,
  practice = false,
  audioAlreadyComplete = false,
  reviewStartedAt,
  frozen = false,
  onReviewExpired,
  visualRedesign = false,
}: {
  scenario: CallScenario;
  media: Record<string, MediaReference>;
  value: CallResponse;
  onChange: (response: CallResponse) => void;
  onPlaybackChange?: (status: "idle" | "live" | "complete") => void;
  practice?: boolean;
  /** When true (e.g. resumed after save), skip single-play gate. */
  audioAlreadyComplete?: boolean;
  /** Epoch ms the review minute began; set by the parent when the audio ends. */
  reviewStartedAt?: number;
  /** The record can no longer be edited. */
  frozen?: boolean;
  onReviewExpired?: () => void;
  visualRedesign?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playback, setPlayback] = useState<"idle" | "live" | "complete">(
    audioAlreadyComplete ? "complete" : "idle",
  );
  const [playbackSeconds, setPlaybackSeconds] = useState(0);

  useEffect(() => {
    if (audioAlreadyComplete) onPlaybackChange?.("complete");
    // Notify parent once when resumed with completed audio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioAlreadyComplete]);
  const availableSections = sectionMeta.filter((section) => scenario.fields.some((field) => field.section === section.id));
  const [section, setSection] = useState<string>(availableSections[0]?.id ?? "caller");
  const completed = useMemo(() => scenario.fields.filter((field) => value.fields[field.id]?.trim()).length, [scenario.fields, value.fields]);
  const mediaItem = media[scenario.mediaId];
  const reviewSeconds = practice ? undefined : scenario.reviewSeconds;
  const [now, setNow] = useState(() => Date.now());
  const reviewRemaining =
    reviewSeconds !== undefined && reviewStartedAt
      ? Math.max(0, reviewSeconds - Math.max(0, (now - reviewStartedAt) / 1_000))
      : null;
  const locked = frozen || reviewRemaining === 0;
  const audioDuration = scenario.audioDurationSeconds ?? audioRef.current?.duration ?? 0;
  const temporalProgress = reviewRemaining !== null && reviewSeconds
    ? { label: "Review time", value: Math.max(0, Math.min(100, (reviewRemaining / reviewSeconds) * 100)) }
    : playback === "live" && audioDuration > 0
      ? { label: "Call time left", value: Math.max(0, Math.min(100, (1 - playbackSeconds / audioDuration) * 100)) }
      : null;
  // The review minute shows in the shell header, like every other clock.
  useStageTimer(
    reviewRemaining !== null && !locked
      ? { seconds: Math.ceil(reviewRemaining), label: "Review time" }
      : null,
  );

  useEffect(() => {
    if (playback !== "live" && (reviewSeconds === undefined || !reviewStartedAt || frozen)) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (playback === "live") setPlaybackSeconds(audioRef.current?.currentTime ?? 0);
    }, 100);
    return () => window.clearInterval(timer);
  }, [frozen, playback, reviewSeconds, reviewStartedAt]);

  const expiredNotified = useRef(false);
  useEffect(() => {
    if (reviewRemaining === 0 && !frozen && !expiredNotified.current) {
      expiredNotified.current = true;
      onReviewExpired?.();
    }
  }, [frozen, onReviewExpired, reviewRemaining]);

  /** Seconds on the attempt clock: audio position, then audio end + review time. */
  const clockSeconds = () => {
    if (playback === "live") return audioRef.current?.currentTime ?? 0;
    if (reviewStartedAt) {
      const duration = scenario.audioDurationSeconds ?? audioRef.current?.duration ?? 0;
      return duration + Math.max(0, (Date.now() - reviewStartedAt) / 1_000);
    }
    return audioRef.current?.currentTime ?? 0;
  };
  const startCall = async () => {
    if (!audioRef.current || playback !== "idle") return;
    try {
      await audioRef.current.play();
      setPlayback("live");
      onPlaybackChange?.("live");
    } catch {
      setPlayback("idle");
    }
  };

  const updateField = (field: CallField, nextValue: string) => {
    if (locked) return;
    const at = Math.round(clockSeconds() * 1_000) / 1_000;
    onChange({
      ...value,
      fields: { ...value.fields, [field.id]: nextValue },
      fieldTimings: {
        ...value.fieldTimings,
        [field.id]: Math.round(at * 100) / 100,
      },
      ...(reviewSeconds !== undefined
        ? {
            fieldEdits: {
              ...value.fieldEdits,
              [field.id]: appendEdit(value.fieldEdits?.[field.id] ?? [], at, nextValue, field.control === "textarea"),
            },
          }
        : {}),
    });
  };
  const fieldDisabled = (!practice && playback === "idle") || locked;

  return (
    <section className={`grid border bg-card lg:grid-cols-[320px_minmax(0,1fr)] ${visualRedesign ? `${practice ? "min-h-0" : "min-h-[560px]"} overflow-hidden rounded-xl border-primary/20` : "min-h-[560px] border-border"}`} aria-labelledby={`${scenario.id}-title`}>
      <aside className={visualRedesign ? "border-b border-primary/20 bg-primary/5 p-5 lg:self-start lg:border-b-0 lg:border-r" : "border-b border-border bg-muted/20 p-5 lg:sticky lg:top-[67px] lg:max-h-[calc(100dvh-67px)] lg:overflow-y-auto lg:self-start lg:border-b-0 lg:border-r"}>
        <p className="text-sm text-muted-foreground">{practice ? "Unscored practice" : "Recorded call"}</p>
        <h1 id={`${scenario.id}-title`} className="mt-1 text-xl font-semibold">{scenario.title}</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{scenario.context}</p>

        <div className={visualRedesign ? "mt-5 rounded-lg border border-border bg-card p-4" : "mt-5 border border-border bg-card p-4"}>
          <div className="flex items-center gap-2 text-sm font-semibold"><Headphones className="h-4 w-4 text-primary" aria-hidden="true" /> Caller audio</div>
          {mediaItem ? practice ? (
            <audio ref={audioRef} className="mt-3 w-full" controls preload="metadata">
              <source src={mediaItem.url} />
              Your browser does not support the audio element.
            </audio>
          ) : (
            <div className="mt-3">
              <audio ref={audioRef} preload="metadata" onTimeUpdate={(event) => setPlaybackSeconds(event.currentTarget.currentTime)} onEnded={() => { setPlayback("complete"); onPlaybackChange?.("complete"); }}>
                <source src={mediaItem.url} />
                Your browser does not support the audio element.
              </audio>
              {playback === "idle" ? (
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-sm bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => void startCall()}
                >
                  <Play className="h-4 w-4" aria-hidden="true" /> Start the call
                </button>
              ) : (
                <p
                  className={`flex min-h-11 items-center gap-2 rounded-sm border px-4 text-sm font-medium ${
                    playback === "live"
                      ? "border-destructive/50 bg-destructive/10 text-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {playback === "live" ? (
                    <span className="h-2 w-2 rounded-full bg-destructive motion-safe:animate-pulse" aria-hidden="true" />
                  ) : (
                    <Radio className="h-4 w-4" aria-hidden="true" />
                  )}
                  {playback === "live" ? "Call in progress" : "Call ended"}
                </p>
              )}
            </div>
          ) : (
            <p role="alert" className="mt-3 text-sm text-destructive">Audio could not be loaded.</p>
          )}
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {practice
              ? "Use the controls freely while learning the workspace."
              : "The call plays once, with no pause or replay. Fields open when it starts, and the time of each entry is recorded."}
          </p>
          {reviewRemaining !== null ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="text-sm font-medium">
                {locked ? "Record closed" : `Review time ${formatClock(Math.ceil(reviewRemaining))}`}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {locked
                  ? "Review complete. This record is now closed."
                  : "Check and correct your record. It closes automatically when the minute ends."}
              </p>
            </div>
          ) : null}
          {temporalProgress ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="mb-2 text-xs font-medium">{temporalProgress.label}</p>
              <div role="progressbar" aria-label={temporalProgress.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(temporalProgress.value)} className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-[width] duration-100 ease-linear motion-reduce:transition-none" style={{ width: `${temporalProgress.value}%` }} />
              </div>
            </div>
          ) : null}
          <p className="sr-only" aria-live="polite">
            {locked
              ? "Review complete. The record is closed."
              : reviewRemaining !== null
                ? Math.ceil(reviewRemaining) === 10
                  ? "Ten seconds of review remaining."
                  : "Call ended. One minute to review your record."
                : playback === "live"
                  ? "Call in progress."
                  : ""}
          </p>
        </div>

        <div className="mt-4 border-t border-border pt-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Record completion</span><span className="font-semibold tabular-nums text-foreground">{completed}/{scenario.fields.length}</span></div>
          <div className="mt-2 h-1.5 bg-muted" role="progressbar" aria-label="Record completion" aria-valuemin={0} aria-valuemax={scenario.fields.length} aria-valuenow={completed}>
            <div className="h-full bg-primary" style={{ width: `${scenario.fields.length ? completed / scenario.fields.length * 100 : 0}%` }} />
          </div>
        </div>
      </aside>

      <div className="min-w-0 p-5 sm:p-6">
        <Tabs value={section} onValueChange={setSection}>
          <TabsList className={visualRedesign ? "grid h-auto w-full grid-cols-2 gap-2 rounded-lg bg-primary/5 p-2 sm:grid-cols-4" : "grid h-auto w-full rounded-sm border border-border bg-muted/30 p-0"} style={visualRedesign ? undefined : { gridTemplateColumns: `repeat(${availableSections.length}, minmax(0, 1fr))` }} aria-label="Call record sections">
            {availableSections.map((item) => {
              const fields = scenario.fields.filter((field) => field.section === item.id);
              const sectionComplete = fields.filter((field) => value.fields[field.id]?.trim()).length;
              return (
                <TabsTrigger key={item.id} value={item.id} className={visualRedesign ? "min-h-12 min-w-0 rounded-md border border-border bg-card px-2 text-xs shadow-none data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none sm:text-sm" : "min-h-12 rounded-none border-r border-border px-2 text-xs shadow-none last:border-r-0 data-[state=active]:bg-card data-[state=active]:shadow-none sm:text-sm"}>
                  <span>{item.label}</span>
                  {sectionComplete === fields.length ? <Check className={visualRedesign ? "ml-2 h-3.5 w-3.5" : "ml-2 h-3.5 w-3.5 text-primary"} aria-label="Complete" /> : <span className={visualRedesign ? "ml-2 tabular-nums opacity-75" : "ml-2 tabular-nums text-muted-foreground"}>{sectionComplete}/{fields.length}</span>}
                </TabsTrigger>
              );
            })}
          </TabsList>

          {availableSections.map((item) => {
            const fields = scenario.fields.filter((field) => field.section === item.id);
            return (
              <TabsContent key={item.id} value={item.id} className={visualRedesign ? "mt-5 rounded-lg border border-primary/20 bg-primary/5 p-5 focus-visible:ring-offset-4 sm:p-6" : "mt-5 border-0 focus-visible:ring-offset-4"}>
                <div className="mb-5 border-b border-border pb-3">
                  <h2 className="text-lg font-semibold">{item.label} information</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Record only information supported by the call.</p>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  {fields.map((field) => (
                    <label key={field.id} className={field.control === "textarea" ? "text-sm font-semibold sm:col-span-2" : "text-sm font-semibold"}>
                      {field.label}
                      {field.control === "select" ? (
                        <select
                          className="mt-2 min-h-11 w-full rounded-sm border border-border bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          value={value.fields[field.id] ?? ""}
                          disabled={fieldDisabled}
                          onChange={(event) => updateField(field, event.target.value)}
                        >
                          <option value="">Select an option</option>
                          {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : field.control === "textarea" ? (
                        <textarea
                          className="mt-2 min-h-40 w-full rounded-sm border border-border bg-background p-3 font-normal leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          value={value.fields[field.id] ?? ""}
                          disabled={fieldDisabled}
                          maxLength={2_000}
                          onChange={(event) => updateField(field, event.target.value)}
                        />
                      ) : (
                        <input
                          className="mt-2 min-h-11 w-full rounded-sm border border-border bg-background px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          inputMode={field.inputMode}
                          value={value.fields[field.id] ?? ""}
                          disabled={fieldDisabled}
                          maxLength={200}
                          onChange={(event) => updateField(field, event.target.value)}
                        />
                      )}
                    </label>
                  ))}
                </div>
              </TabsContent>
            );
          })}
        </Tabs>
      </div>
    </section>
  );
}
