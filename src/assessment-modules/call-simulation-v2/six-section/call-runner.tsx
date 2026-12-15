"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Headphones, Pause, Play, RotateCcw } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { MediaReference } from "../../types";
import { IncidentLog } from "./incident-log";
import {
  absoluteSeconds,
  canEdit,
  closeLog,
  phaseAt,
  recordEdit,
  type CallLog,
  type SixSectionCall,
} from "./model";

function ProgressBar({ label, value, tone = "primary" }: { label: string; value: number; tone?: "primary" | "warning" }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div>
      <p className="mb-2 text-xs font-semibold">{label}</p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped)}
        className="h-2.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-linear motion-reduce:transition-none ${tone === "warning" ? "bg-amber-600" : "bg-primary"}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Runs one call on the six-section log: optional spoken briefing, a "ready?"
 * confirmation, a five-second countdown, then the recording with no pause,
 * replay or seek. Editing opens at call start and closes at the review
 * deadline; the log then locks for good. A reload or media failure during the
 * recording closes the log as interrupted: there is no hidden restart.
 */
export function SixSectionCallRunner({
  call,
  media,
  log,
  onLogChange,
  practice = false,
}: {
  call: SixSectionCall;
  media: Record<string, MediaReference>;
  log: CallLog;
  onLogChange: (log: CallLog) => void;
  practice?: boolean;
}) {
  const timing = call.timing;
  const audioRef = useRef<HTMLAudioElement>(null);
  const logRef = useRef(log);
  logRef.current = log;
  const [seconds, setSeconds] = useState(0);
  const [briefingPlaying, setBriefingPlaying] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [section, setSection] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  // Set when the browser refused to start the recording without a fresh tap.
  const [needsTap, setNeedsTap] = useState(false);
  const briefingUrl = call.media.briefing ? media[call.media.briefing]?.url : undefined;
  const runUrl = media[call.media.run]?.url;
  // The recording opens with a spoken "call starting" cue before the caller.
  // The five-second countdown replaces it: playback starts at the caller, so
  // the log unlocks the moment the countdown ends. Positions are still
  // measured on the same recording, so timing and marking are unchanged.
  const callOffset = Math.max(0, timing.callStartSeconds - timing.gateSeconds);

  const update = useCallback((next: CallLog) => {
    logRef.current = next;
    onLogChange(next);
  }, [onLogChange]);

  // A log found mid-recording on mount was interrupted (reload, navigation).
  useEffect(() => {
    if (logRef.current.status === "countdown" || logRef.current.status === "playing") {
      update(closeLog(logRef.current, "interrupted"));
    } else if (logRef.current.status === "idle" && !call.media.briefing) {
      update({ ...logRef.current, status: "ready" });
    }
    // Mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stop audio if the stage unmounts.
  useEffect(() => () => audioRef.current?.pause(), []);

  // Track the call position while recording.
  useEffect(() => {
    if (log.status !== "playing") return;
    const timer = window.setInterval(() => {
      const audio = audioRef.current;
      if (!audio) return;
      const t = absoluteSeconds(timing, audio.currentTime);
      setSeconds(t);
      if (t >= timing.deadlineSeconds && !logRef.current.locked) {
        // Editing closes at the deadline even if closing narration continues.
        update(closeLog(logRef.current, "done"));
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [log.status, timing, update]);

  const startRecording = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !runUrl) {
      update(closeLog(logRef.current, "interrupted"));
      setMediaError("The call recording could not be loaded.");
      return;
    }
    audio.muted = false;
    audio.currentTime = callOffset;
    void audio.play().then(
      () => {
        setNeedsTap(false);
        setSeconds(absoluteSeconds(timing, audio.currentTime));
        update({ ...logRef.current, status: "playing" });
      },
      (error: unknown) => {
        if (error instanceof DOMException && error.name === "NotAllowedError") {
          // Autoplay was blocked: ask for one tap rather than losing the call.
          setNeedsTap(true);
          return;
        }
        update(closeLog(logRef.current, "interrupted"));
        setMediaError("The call recording could not start.");
      }
    );
  }, [callOffset, runUrl, timing, update]);

  // Countdown, then the recording.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      startRecording();
      return;
    }
    const timer = window.setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, startRecording]);

  // Runs inside the "Yes, start" click: load the recording and play it muted
  // for a moment so the browser lets it start unattended after the countdown.
  const beginCountdown = () => {
    const audio = audioRef.current;
    if (audio && runUrl) {
      audio.src = runUrl;
      audio.muted = true;
      void audio.play().then(
        () => {
          audio.pause();
          audio.currentTime = callOffset;
        },
        () => undefined
      );
    }
    update({ ...logRef.current, status: "countdown" });
    setCountdown(timing.countdownSeconds);
  };

  const playBriefing = () => {
    const audio = audioRef.current;
    if (!audio || !briefingUrl) return;
    if (logRef.current.status === "idle" || audio.src !== new URL(briefingUrl, window.location.href).href) {
      audio.src = briefingUrl;
      audio.currentTime = 0;
    }
    if (logRef.current.status === "idle") update({ ...logRef.current, status: "briefing" });
    void audio.play().then(() => setBriefingPlaying(true)).catch(() => setMediaError("The instructions could not play."));
  };
  const pauseBriefing = () => {
    audioRef.current?.pause();
    setBriefingPlaying(false);
  };
  const replayBriefing = () => {
    const audio = audioRef.current;
    if (!audio || !briefingUrl) return;
    audio.src = briefingUrl;
    audio.currentTime = 0;
    void audio.play().then(() => setBriefingPlaying(true)).catch(() => undefined);
  };

  const onEnded = () => {
    if (logRef.current.status === "briefing" || logRef.current.status === "ready") {
      setBriefingPlaying(false);
      if (logRef.current.status === "briefing") update({ ...logRef.current, status: "ready" });
      return;
    }
    if (logRef.current.status === "playing") update(closeLog(logRef.current, "done"));
  };
  const onPause = () => {
    // The recording cannot be paused: resume anything that pauses it.
    const audio = audioRef.current;
    if (audio && logRef.current.status === "playing" && !audio.ended) void audio.play().catch(() => undefined);
  };
  const onError = () => {
    if (logRef.current.status === "playing") {
      update(closeLog(logRef.current, "interrupted"));
      setMediaError("The call recording stopped. Your entries are saved; contact support if this happens again.");
    } else {
      setMediaError("The audio could not be loaded.");
    }
  };

  const onFieldChange = (field: string, value: string) => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = recordEdit(logRef.current, timing, absoluteSeconds(timing, audio.currentTime), field, value);
    if (next !== logRef.current) update(next);
  };

  const status = log.status;
  const phase = status === "playing" ? phaseAt(timing, seconds) : null;
  const editable = status === "playing" && canEdit(timing, seconds) && !log.locked;
  const callProgress = ((seconds - timing.callStartSeconds) / (timing.callEndSeconds - timing.callStartSeconds)) * 100;
  const reviewLeft = ((timing.deadlineSeconds - seconds) / (timing.deadlineSeconds - timing.reviewStartSeconds)) * 100;
  const warning = seconds >= timing.warningSeconds;

  let banner: { title: string; detail: string };
  if (status === "idle" || status === "briefing") {
    banner = { title: "Listen to the instructions", detail: "The incident log opens for typing when the call starts." };
  } else if (status === "ready") {
    banner = { title: "Ready when you are", detail: "When you start, a five-second countdown runs and then the call plays. It cannot be paused or replayed." };
  } else if (status === "countdown") {
    banner = { title: "The call is about to start", detail: "The incident log opens as soon as the countdown ends." };
  } else if (status === "done") {
    banner = { title: "Log closed", detail: practice ? "Practice is complete. Your practice entries are not marked." : "This log is now locked and saved." };
  } else if (status === "interrupted") {
    banner = { title: "Recording interrupted", detail: "The log was closed with the entries saved so far. It cannot be restarted." };
  } else if (phase === "instructions") {
    banner = { title: "The call is about to start", detail: "Typing opens when the caller begins." };
  } else if (phase === "call") {
    banner = { title: "Call in progress", detail: "Record relevant information in the incident log." };
  } else if (phase === "transition") {
    banner = { title: "The call has ended", detail: "You can keep editing. The review minute starts shortly." };
  } else {
    banner = warning
      ? { title: "Review closing soon", detail: "Finish your last changes now. The log locks automatically." }
      : { title: "Review your log", detail: "You have one minute to check and complete your entries." };
  }

  return (
    <section aria-labelledby={`${call.id}-runner-title`} className="space-y-5">
      <audio ref={audioRef} preload="auto" onEnded={onEnded} onPause={onPause} onError={onError} />
      <div className="grid gap-4 rounded-xl border border-primary/20 bg-primary/5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">{practice ? "Unscored practice" : "Assessed call"}</p>
          <h2 id={`${call.id}-runner-title`} className="mt-1 text-xl font-semibold">{call.title}</h2>
          <p className="mt-3 text-sm font-semibold" aria-live="polite">{banner.title}</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{banner.detail}</p>
          {mediaError ? <p role="alert" className="mt-2 text-sm text-destructive">{mediaError}</p> : null}
        </div>
        <div className="space-y-3 rounded-lg border border-border bg-card p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><Headphones className="h-4 w-4 text-primary" aria-hidden="true" /> Call audio</p>
          {(status === "idle" || status === "briefing" || status === "ready") && briefingUrl ? (
            <div className="flex flex-wrap gap-2">
              {briefingPlaying ? (
                <Button type="button" variant="outline" className="min-h-11" onClick={pauseBriefing}><Pause className="h-4 w-4" aria-hidden="true" /> Pause instructions</Button>
              ) : status === "ready" ? (
                <Button type="button" variant="outline" className="min-h-11" onClick={replayBriefing}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Replay instructions</Button>
              ) : (
                <Button type="button" className="min-h-11" onClick={playBriefing}><Play className="h-4 w-4" aria-hidden="true" /> {status === "idle" ? "Play instructions" : "Resume instructions"}</Button>
              )}
            </div>
          ) : null}
          {status === "ready" ? (
            <Button type="button" className="min-h-11 w-full" onClick={() => { pauseBriefing(); setConfirmOpen(true); }}>Start the call</Button>
          ) : null}
          {status === "playing" && phase !== "review" && phase !== "closed" ? (
            <ProgressBar label={phase === "instructions" ? "Call starting" : "Call progress"} value={phase === "instructions" ? 0 : phase === "transition" ? 100 : callProgress} />
          ) : null}
          {status === "playing" && (phase === "review" || phase === "closed") ? (
            <ProgressBar label="Review time" value={reviewLeft} tone={warning ? "warning" : "primary"} />
          ) : null}
          {status === "done" || status === "interrupted" ? <p className="text-sm text-muted-foreground">The recording has finished.</p> : null}
        </div>
      </div>

      <IncidentLog
        groups={call.groups}
        values={log.values}
        active={section}
        onSelect={setSection}
        onChange={onFieldChange}
        disabled={!editable}
        idPrefix={`${call.id}-log`}
      />

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you ready to start the call?</AlertDialogTitle>
            <AlertDialogDescription>
              A five-second countdown runs, then the call plays once. It cannot be paused, replayed or skipped.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction onClick={beginCountdown}>
              Yes, start
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {needsTap && countdown === null ? (
        <div role="alertdialog" aria-modal="true" aria-label="Start the call" className="fixed inset-0 z-50 grid place-items-center bg-background/85">
          <div className="max-w-sm space-y-4 text-center">
            <p className="text-sm text-muted-foreground">Your browser needs one more tap to play the call.</p>
            <Button type="button" className="min-h-11" onClick={startRecording}><Play className="h-4 w-4" aria-hidden="true" /> Start the call</Button>
          </div>
        </div>
      ) : null}

      {countdown !== null ? (
        <div role="alertdialog" aria-modal="true" aria-label="Call starting" className="fixed inset-0 z-50 grid place-items-center bg-background/85">
          <div className="text-center">
            <p className="text-sm font-semibold text-muted-foreground">The call starts in</p>
            <p className="mt-2 text-8xl font-semibold tabular-nums text-primary" aria-live="assertive">{countdown}</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
