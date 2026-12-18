"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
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
import {
  CALL_COPY,
  CONFIRM_DESCRIPTION,
  COUNTDOWN_COPY,
  FINISH_LABEL,
  LANDING_STEPS,
  NEXT_CALL_LABEL,
  PHASE_COPY,
  type CallNumber,
} from "./copy";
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
import { useSoundCheck } from "./sound-check";

function ProgressBar({
  label,
  value,
  valueText,
  tone = "primary",
}: {
  label: string;
  value: number;
  valueText: string;
  tone?: "primary" | "warning";
}) {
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
        aria-valuetext={valueText}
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
 * Runs one call on the six-section log. The call opens on its own welcome
 * page (CTRL's "landing"): Next asks "Are you ready…?", and Yes opens the
 * incident log with a five-second countdown before the recording plays with
 * no pause, replay or seek. Editing opens at call start and closes at the
 * review deadline; the call is complete only when the recording ends, so the
 * closing narration plays out before Next appears. A reload or media failure
 * during the recording closes the log as interrupted: there is no hidden
 * restart.
 */
export function SixSectionCallRunner({
  call,
  callNumber,
  media,
  log,
  onLogChange,
  onNext,
  onRestartPractice,
  autoStart = false,
}: {
  call: SixSectionCall;
  callNumber: CallNumber;
  media: Record<string, MediaReference>;
  log: CallLog;
  onLogChange: (log: CallLog) => void;
  /** Shows CTRL's next-call / finish action once the log is complete. */
  onNext?: () => void;
  /** Practice only: an interrupted practice can go back to its welcome. */
  onRestartPractice?: () => void;
  /** Skip the welcome: the candidate already confirmed this call elsewhere. */
  autoStart?: boolean;
}) {
  const practice = callNumber === 0;
  const copy = CALL_COPY[callNumber];
  const timing = call.timing;
  const audioRef = useRef<HTMLAudioElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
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

  // Runs inside the "Yes" click: load the recording and play it muted for a
  // moment so the browser lets it start unattended after the countdown.
  const beginCountdown = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      setBriefingPlaying(false);
    }
    if (audio && runUrl) {
      audio.src = runUrl;
      audio.muted = true;
      void audio.play().then(
        () => {
          // Only while still counting down: a slow load can resolve after
          // the recording has already started.
          if (logRef.current.status !== "countdown") return;
          audio.pause();
          audio.currentTime = callOffset;
        },
        () => undefined
      );
    }
    update({ ...logRef.current, status: "countdown" });
    setCountdown(timing.countdownSeconds);
  }, [callOffset, runUrl, timing.countdownSeconds, update]);

  // A log found mid-recording on mount was interrupted (reload, navigation).
  // Otherwise the call waits on its welcome page: listening to the optional
  // spoken instructions is never required before Next.
  useEffect(() => {
    if (logRef.current.status === "countdown" || logRef.current.status === "playing") {
      update(closeLog(logRef.current, "interrupted"));
    } else if (logRef.current.status === "idle" || logRef.current.status === "briefing") {
      if (autoStart) beginCountdown();
      else update({ ...logRef.current, status: "ready" });
    } else if (logRef.current.status === "ready" && autoStart) {
      beginCountdown();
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
        // The call completes only when the recording ends.
        update({ ...logRef.current, locked: true });
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [log.status, timing, update]);

  const startRecording = useCallback(() => {
    // The recording may already have failed during the countdown.
    if (logRef.current.status !== "countdown") return;
    const audio = audioRef.current;
    if (!audio || !runUrl) {
      update(closeLog(logRef.current, "interrupted"));
      setMediaError("The call recording could not be loaded.");
      return;
    }
    const play = () => {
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
    };
    // A seek before the metadata has loaded is dropped and the recording
    // would start from the beginning: wait for it on slow connections.
    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) play();
    else audio.addEventListener("loadedmetadata", play, { once: true });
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

  const toggleBriefing = () => {
    const audio = audioRef.current;
    if (!audio || !briefingUrl) return;
    if (briefingPlaying) {
      audio.pause();
      setBriefingPlaying(false);
      return;
    }
    if (audio.src !== new URL(briefingUrl, window.location.href).href) {
      audio.src = briefingUrl;
      audio.currentTime = 0;
    }
    void audio.play().then(() => setBriefingPlaying(true)).catch(() => setMediaError("The instructions could not play."));
  };

  const onEnded = () => {
    if (logRef.current.status === "playing") {
      update(closeLog(logRef.current, "done"));
      return;
    }
    // The optional spoken instructions finished: this never completes a call.
    setBriefingPlaying(false);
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
    } else if (logRef.current.status === "countdown") {
      // The recording failed to load: the call cannot start, so it closes
      // rather than waiting on "Get ready" for audio that will never play.
      setCountdown(null);
      update(closeLog(logRef.current, "interrupted"));
      setMediaError("The call recording could not be loaded.");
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

  const soundCheck = useSoundCheck(briefingPlaying);
  const status = log.status;
  const onWelcome = status === "idle" || status === "briefing" || status === "ready";

  // Each view announces itself: the welcome on arrival, the log once it opens.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [onWelcome]);

  const phase = status === "playing" ? phaseAt(timing, seconds) : null;
  const editable = status === "playing" && canEdit(timing, seconds) && !log.locked;
  // Remaining time, as in the reference: call bar from call start to call
  // end, review bar over the 60 seconds before the deadline.
  const callLeft = Math.max(0, Math.min(100, ((timing.callEndSeconds - seconds) / (timing.callEndSeconds - timing.callStartSeconds)) * 100));
  const reviewLeft = Math.max(0, Math.min(100, ((timing.deadlineSeconds - seconds) / 60) * 100));
  const warning = seconds >= timing.warningSeconds;

  let banner: { title: string; detail: string };
  if (status === "countdown") banner = PHASE_COPY.countdown;
  else if (status === "done") banner = PHASE_COPY.done;
  else if (status === "interrupted") banner = { title: "Call interrupted", detail: "The log was closed with the entries saved so far. It cannot be restarted." };
  else if (phase === "instructions") banner = PHASE_COPY.instructions;
  else if (phase === "call") banner = PHASE_COPY.call;
  else if (phase === "transition") banner = PHASE_COPY.transition;
  else if (phase === "closed") banner = PHASE_COPY.closed;
  else banner = warning ? PHASE_COPY.warning : PHASE_COPY.review;

  const confirmDialog = (
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.confirm}</AlertDialogTitle>
          <AlertDialogDescription>{CONFIRM_DESCRIPTION}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Back to previous page</AlertDialogCancel>
          <AlertDialogAction onClick={beginCountdown}>Yes</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  // One audio element for the whole call, so the recording primed by the
  // "Yes" click survives the switch from the welcome page to the log.
  const audio = <audio ref={audioRef} preload="auto" onEnded={onEnded} onPause={onPause} onError={onError} />;

  if (onWelcome) {
    return (
      <>
      {audio}
      <section aria-labelledby={`${call.id}-landing-title`} className="rounded-xl border border-primary/20 bg-primary/5 p-6 sm:p-8">
        <h2 ref={headingRef} tabIndex={-1} id={`${call.id}-landing-title`} className="text-2xl font-semibold tracking-tight focus:outline-none">
          {copy.title}
        </h2>
        <p className="mt-3 max-w-3xl text-base leading-7">{copy.intro}</p>
        <div className="mt-5 max-w-3xl space-y-3 rounded-lg border border-border bg-card p-5 text-sm leading-6">
          {LANDING_STEPS.map((step) => (
            <p key={step.lead}>
              <strong>{step.lead}</strong> {step.text}
            </p>
          ))}
        </div>
        <p className="mt-5 text-base font-semibold">{copy.prompt}</p>
        <p role="status" className="mt-1 text-sm text-muted-foreground">
          {briefingPlaying ? "Listening to instructions…" : copy.ready}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {briefingUrl ? (
            <Button type="button" variant="outline" className="min-h-11" onClick={toggleBriefing}>
              {briefingPlaying ? "Pause instructions" : "Listen to instructions"}
            </Button>
          ) : null}
          <Button type="button" className="min-h-11 px-6" onClick={() => setConfirmOpen(true)}>
            Next
          </Button>
          {soundCheck.button}
        </div>
        {soundCheck.status}
        {mediaError ? <p role="alert" className="mt-3 text-sm text-destructive">{mediaError}</p> : null}
        {confirmDialog}
      </section>
      </>
    );
  }

  return (
    <>
    {audio}
    <section aria-labelledby={`${call.id}-runner-title`} className="space-y-5">
      <div className="grid gap-4 rounded-xl border border-primary/20 bg-primary/5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-center">
        <div>
          {practice ? <p className="text-xs font-semibold uppercase tracking-wide text-primary">Practice · unscored</p> : null}
          <h2 ref={headingRef} tabIndex={-1} id={`${call.id}-runner-title`} className="mt-1 text-xl font-semibold focus:outline-none">{copy.title}</h2>
          <p className="mt-3 text-sm font-semibold" role="status">{banner.title}</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{banner.detail}</p>
          {mediaError ? <p role="alert" className="mt-2 text-sm text-destructive">{mediaError}</p> : null}
        </div>
        <div className="space-y-3 rounded-lg border border-border bg-card p-4">
          {status === "playing" && (phase === "instructions" || phase === "call") ? (
            <ProgressBar
              label="Call time remaining"
              value={phase === "instructions" ? 100 : callLeft}
              valueText={phase === "instructions" ? "Call not started" : callLeft === 0 ? "Call finished" : `${Math.round(callLeft)} percent of call time remaining`}
            />
          ) : null}
          {status === "playing" && (phase === "transition" || phase === "review" || phase === "closed") ? (
            <ProgressBar
              label="Review time remaining · 1 minute"
              value={phase === "transition" ? 100 : reviewLeft}
              valueText={phase === "transition" ? "Review not started" : reviewLeft === 0 ? "Review finished" : `${Math.round(reviewLeft)} percent of review time remaining`}
              tone={warning ? "warning" : "primary"}
            />
          ) : null}
          {(status === "done" || (status === "interrupted" && !practice)) && onNext ? (
            <Button type="button" className="min-h-11 w-full whitespace-normal" onClick={onNext}>
              {callNumber === 2 ? FINISH_LABEL : NEXT_CALL_LABEL}
            </Button>
          ) : null}
          {status === "interrupted" && practice && onRestartPractice ? (
            <Button type="button" variant="outline" className="min-h-11 w-full" onClick={onRestartPractice}>
              Return to welcome
            </Button>
          ) : null}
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

      {needsTap && countdown === null ? (
        <div role="alertdialog" aria-modal="true" aria-label="Start the call" className="fixed inset-0 z-50 grid place-items-center bg-background/85">
          <div className="max-w-sm space-y-4 text-center">
            <p className="text-sm text-muted-foreground">Your browser needs one more tap to play the call.</p>
            <Button type="button" className="min-h-11" onClick={startRecording}><Play className="h-4 w-4" aria-hidden="true" /> Start the call</Button>
          </div>
        </div>
      ) : null}

      {countdown !== null ? (
        // The log stays visible behind the countdown; typing opens with the call.
        <div role="dialog" aria-modal="true" aria-labelledby={`${call.id}-countdown-title`} className="fixed inset-0 z-50 grid place-items-center bg-background/40">
          <div className="rounded-xl border border-border bg-card px-10 py-8 text-center shadow-lg">
            <h3 id={`${call.id}-countdown-title`} className="text-lg font-semibold">{COUNTDOWN_COPY.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{COUNTDOWN_COPY.detail}</p>
            <p className="mt-3 text-8xl font-semibold tabular-nums text-primary" role="status" aria-live="polite">{countdown}</p>
          </div>
        </div>
      ) : null}
    </section>
    </>
  );
}
