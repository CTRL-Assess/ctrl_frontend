"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  Check,
  Headphones,
  Keyboard,
  Loader2,
  LockKeyhole,
  Maximize2,
  Network,
  ShieldCheck,
} from "lucide-react";
import { AssessmentAccessibilityControl } from "@/components/accessibility/assessment-accessibility-control";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ASSESSMENT_ACCESSIBILITY_STORAGE_KEY, useAccessibilitySettings } from "@/hooks/use-accessibility-settings";
import {
  detectAssessmentDevice,
  type AssessmentDeviceEligibility,
} from "@/lib/assessment-device-eligibility";
import { AssessmentRuntimeClient } from "@/lib/assessment-runtime-client";
import { AssessmentPositionStrip } from "./assessment-position-strip";
import type { AssessmentReadiness, LaunchEnvelope } from "../types";

type Props<TPractice, TPracticeState, TContent> = {
  candidateSessionDocumentId: string;
  slug: string;
  createPracticeState: (practice: TPractice) => TPracticeState;
  isPracticeComplete: (state: TPracticeState) => boolean;
  renderPractice: (
    practice: TPractice,
    state: TPracticeState,
    setState: (state: TPracticeState) => void,
    media: Record<string, { url: string; sha256: string }>,
  ) => ReactNode;
  renderExploration: (
    practice: TPractice,
    media: Record<string, { url: string; sha256: string }>,
  ) => ReactNode;
  /** Optional media beside the written guidance (spoken instructions, example video). */
  renderInstructionMedia?: (
    practice: TPractice,
    media: Record<string, { url: string; sha256: string }>,
  ) => ReactNode;
  renderAssessment: (launch: LaunchEnvelope<TContent>) => ReactNode;
};

export function AssessmentPreparationJourney<TPractice, TPracticeState, TContent>({
  candidateSessionDocumentId,
  slug,
  createPracticeState,
  isPracticeComplete,
  renderPractice,
  renderExploration,
  renderInstructionMedia,
  renderAssessment,
}: Props<TPractice, TPracticeState, TContent>) {
  const [readiness, setReadiness] =
    useState<AssessmentReadiness<TPractice> | null>(null);
  const [practiceState, setPracticeState] = useState<TPracticeState | null>(null);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [online, setOnline] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [deviceEligibility, setDeviceEligibility] =
    useState<AssessmentDeviceEligibility | null>(null);
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [launch, setLaunch] = useState<LaunchEnvelope<TContent> | null>(null);
  const [resuming, setResuming] = useState(false);
  const [practiceSkipped, setPracticeSkipped] = useState(false);
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);
  const [preparationStage, setPreparationStage] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [startConfirmOpen, setStartConfirmOpen] = useState(false);
  const stageHeadingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { stageHeadingRef.current?.focus(); }, [preparationStage]);
  const {
    settings: accessibilitySettings,
    updateSettings: updateAccessibilitySettings,
    resetSettings: resetAccessibilitySettings,
  } = useAccessibilitySettings({ enabled: true, defaultTheme: "daylight", storageKey: ASSESSMENT_ACCESSIBILITY_STORAGE_KEY });

  useEffect(() => {
    let active = true;
    setLoadingError(null);
    setReadiness(null);
    setPracticeState(null);
    AssessmentRuntimeClient.readiness<TPractice>(candidateSessionDocumentId, slug)
      .then(async (data) => {
        if (!active) return;
        if (data.activeAttemptId) {
          setResuming(true);
          try {
            const resumed = await AssessmentRuntimeClient.resume<TContent>(
              data.activeAttemptId,
            );
            if (!active) return;
            setLaunch(resumed);
            return;
          } catch (error) {
            if (!active) return;
            setLoadingError(
              error instanceof Error
                ? error.message
                : "In-progress attempt could not be resumed",
            );
            setResuming(false);
            return;
          }
        }
        setReadiness(data);
        setPracticeState(createPracticeState(data.practice));
        setResuming(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadingError(error instanceof Error ? error.message : "Readiness could not be loaded");
        setResuming(false);
      });
    return () => {
      active = false;
    };
  }, [candidateSessionDocumentId, createPracticeState, reloadToken, slug]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    setDeviceEligibility(detectAssessmentDevice());
  }, []);

  const needsAudio = readiness?.checks.includes("audio-output") ?? false;
  const fullscreenSupported = typeof document !== "undefined" && Boolean(document.fullscreenEnabled);
  const practiceComplete =
    practiceSkipped ||
    (practiceState !== null && isPracticeComplete(practiceState));
  const checksComplete =
    deviceEligibility?.supported === true &&
    online &&
    (!needsAudio || audioReady);
  const readyToBegin = checksComplete && practiceComplete;

  const testAudio = useCallback(async () => {
    const AudioContextCtor = window.AudioContext
      ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    const context = new AudioContextCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 620;
    gain.gain.value = 0.08;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.35);
    await new Promise((resolve) => setTimeout(resolve, 450));
    await context.close();
    setAudioReady(true);
  }, []);

  const begin = useCallback(async () => {
    if (!readyToBegin || launching) return;
    const latestDeviceEligibility = detectAssessmentDevice();
    setDeviceEligibility(latestDeviceEligibility);
    if (!latestDeviceEligibility.supported) {
      setLaunchError(latestDeviceEligibility.detail);
      return;
    }
    setLaunching(true);
    setLaunchError(null);
    try {
      if (fullscreenSupported && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen().catch(() => undefined);
      }
      setLaunch(await AssessmentRuntimeClient.start<TContent>(
        candidateSessionDocumentId,
        slug,
        crypto.randomUUID(),
      ));
    } catch (error) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setLaunchError(error instanceof Error ? error.message : "The assessed section could not be started");
    } finally {
      setLaunching(false);
    }
  }, [candidateSessionDocumentId, fullscreenSupported, launching, readyToBegin, slug]);

  const technicalChecks = useMemo(() => [
    {
      label: "Desktop keyboard device",
      detail: deviceEligibility?.detail ?? "Checking device compatibility…",
      ready: deviceEligibility?.supported === true,
      icon: Keyboard,
      action: undefined,
    },
    ...(needsAudio ? [{
      label: "Audio output",
      detail: audioReady ? "Test tone confirmed" : "Play a short test tone",
      ready: audioReady,
      icon: Headphones,
      action: testAudio,
    }] : []),
    {
      label: "Network",
      detail: online ? "Connection available" : "No network connection",
      ready: online,
      icon: Network,
      action: undefined,
    },
    {
      label: "Immersive fullscreen",
      detail: fullscreenSupported
        ? "Available when compatible with your access technology"
        : "Unavailable; this does not prevent assessment access",
      ready: true,
      icon: Maximize2,
      action: undefined,
    },
  ], [audioReady, deviceEligibility, fullscreenSupported, needsAudio, online, testAudio]);

  if (launch) return renderAssessment(launch);
  if (loadingError) {
    if (/locked|interrupted/i.test(loadingError)) {
      return (
        <main className="mx-auto max-w-3xl p-6">
          <div role="alert" className="border border-destructive/40 bg-destructive/10 p-6 rounded-lg text-foreground space-y-4">
            <h1 className="text-xl font-semibold text-foreground">Attempt Interrupted and Locked</h1>
            <p className="text-sm leading-6 text-muted-foreground">
              Your attempt has been locked because of an integrity interruption or time limit. Candidates cannot continue or restart this attempt. Please contact CTRL support or your hiring manager using Support tickets in your candidate portal.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                type="button"
                className="min-h-11 px-5 rounded-md"
                onClick={() => { window.location.href = "/candidate-dashboard"; }}
              >
                Exit
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 px-5 rounded-md"
                onClick={() => { window.location.href = "/candidate-dashboard/help-support"; }}
              >
                Open support
              </Button>
            </div>
          </div>
        </main>
      );
    }
    return (
      <main className="mx-auto max-w-3xl p-6">
        <div role="alert" className="border border-destructive/40 bg-destructive/10 p-5 text-foreground">
          <h1 className="font-semibold">Assessment unavailable</h1>
          <p className="mt-2 text-sm">{loadingError}</p>
          <Button
            type="button"
            className="mt-4 min-h-11 rounded-sm"
            onClick={() => {
              setLoadingError(null);
              setReloadToken((value) => value + 1);
            }}
          >
            Retry
          </Button>
        </div>
      </main>
    );
  }
  if (resuming || !readiness || practiceState === null) {
    return (
      <main className="grid min-h-[70vh] place-items-center bg-background text-foreground">
        <p className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {resuming
            ? "Resuming your in-progress assessment…"
            : "Loading assessment preparation…"}
        </p>
      </main>
    );
  }

  const readinessSteps = ["Welcome", "Instructions", "Explore", "Practice welcome", "Practice workspace", "Assessed welcome"];

  return (
    <main id="main-content" className="min-h-screen bg-background text-foreground">
      <AssessmentAccessibilityControl settings={accessibilitySettings} updateSettings={updateAccessibilitySettings} resetSettings={resetAccessibilitySettings} />
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8 sm:py-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-4 sm:gap-6">
              <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-foreground/85">
                Assessment preparation
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                {readiness.module.title}
              </h1>
              <p className="mt-2 text-sm leading-6 text-primary-foreground/90 sm:text-base">
                {readiness.module.description}
              </p>
              </div>
            </div>
            <div className="flex items-start lg:shrink-0">
              <dl className="grid w-full grid-cols-3 divide-x divide-border rounded-md border border-border bg-card text-card-foreground text-sm sm:w-auto">
              <div className="px-4 py-3">
                <dt className="text-xs text-muted-foreground">Duration</dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  {readiness.module.durationMinutes.minimum}–{readiness.module.durationMinutes.maximum} min
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-xs text-muted-foreground">Release</dt>
                <dd className="mt-1 font-semibold tabular-nums">{readiness.module.releaseVersion}</dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-xs text-muted-foreground">Delivery</dt>
                <dd className="mt-1 font-semibold capitalize">
                  {readiness.delivery.deliveryVariant.replaceAll("-", " ")}
                </dd>
              </div>
              </dl>
            </div>
          </div>
        </div>
      </header>

      <AssessmentPositionStrip
        nodes={readinessSteps.map((title, index) => ({ id: `preparation-${index}`, kind: "preparation", title, assessed: false }))}
        currentIndex={preparationStage}
        scope="preparation"
      />

      <div className={`mx-auto grid max-w-7xl grid-cols-1 gap-6 px-5 py-7 sm:px-8 ${preparationStage === 5 ? "lg:grid-cols-[minmax(0,1fr)_300px]" : ""}`}>
        <div className="min-w-0 space-y-6">
          {preparationStage === 0 ? (
            <section className="grid gap-6 rounded-xl border border-primary/20 bg-primary/5 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(250px,360px)] lg:items-center" aria-labelledby="welcome-title">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">Your assessment</p>
                <h2 ref={stageHeadingRef} tabIndex={-1} id="welcome-title" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Welcome to {readiness.module.title}</h2>
                <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">{readiness.module.description}</p>
                <p className="mt-4 max-w-2xl text-sm leading-7">You can read the instructions and try the practice workspace before starting.</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-5 sm:p-6">
                <h3 className="text-base font-semibold">Before the assessed section</h3>
                <ol className="mt-4 space-y-3 text-sm leading-6">
                  <li><span className="font-semibold text-primary">1.</span> Read the instructions.</li>
                  <li><span className="font-semibold text-primary">2.</span> Explore and try the unscored workspace.</li>
                  <li><span className="font-semibold text-primary">3.</span> Confirm when you are ready to begin.</li>
                </ol>
              </div>
            </section>
          ) : null}
          {preparationStage === 1 && <section className="border border-border bg-card" aria-labelledby="brief-title">
            <div className="border-b border-border px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">Before you start</p>
              <h2 ref={stageHeadingRef} tabIndex={-1} id="brief-title" className="mt-1 text-xl font-semibold">Instructions</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Read the guidance below before you begin. You can return to this page during preparation.</p>
            </div>
            <h3 className="px-5 pt-5 text-sm font-semibold">Written guidance</h3>
            <ul className="divide-y divide-border">
              {readiness.instructions.map((instruction) => (
                <li key={instruction} className="flex gap-3 bg-card p-4 text-sm leading-6">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>{instruction}</span>
                </li>
              ))}
            </ul>
            {renderInstructionMedia?.(readiness.practice, readiness.media)}
          </section>}

          {preparationStage === 2 && <section aria-labelledby="explore-title" className="space-y-4">
            <div className="border-b border-border pb-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">Unscored preparation</p>
              <h2 ref={stageHeadingRef} tabIndex={-1} id="explore-title" className="mt-1 text-xl font-semibold">Explore the workspace</h2>
              <p className="mt-2 text-sm text-muted-foreground">Look over the layout and try the controls. Nothing here is timed, saved or marked.</p>
            </div>
            {renderExploration(readiness.practice, readiness.media)}
          </section>}

          {preparationStage === 3 && <section aria-labelledby="practice-welcome-title" className="border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Unscored preparation</p>
            <h2 ref={stageHeadingRef} tabIndex={-1} id="practice-welcome-title" className="mt-2 text-xl font-semibold">Try the practice workspace</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">Use this example to get familiar with the controls. Your practice responses are separate from the assessed attempt and are not scored.</p>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">The assessed timer and monitoring begin only after you confirm the start of the assessed section.</p>
          </section>}

          {preparationStage === 4 && <section aria-labelledby="practice-title">
            <div className="mb-3 flex flex-col gap-2 border-b border-border pb-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Unscored</p>
                <h2 ref={stageHeadingRef} tabIndex={-1} id="practice-title" className="mt-1 text-xl font-semibold">Practice workspace</h2>
              </div>
              <div className="flex max-w-xl flex-col items-start gap-2 sm:items-end">
                <p className="text-sm text-muted-foreground">
                  Monitoring and assessed time begin only after you launch the assessed section.
                </p>
                {deviceEligibility?.supported && !practiceComplete ? (
                  skipConfirmOpen ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs text-muted-foreground">Skip practice and continue to checks?</p>
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-10 rounded-sm"
                        onClick={() => {
                          setPracticeSkipped(true);
                          setSkipConfirmOpen(false);
                        }}
                      >
                        Confirm skip
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-10 rounded-sm"
                        onClick={() => setSkipConfirmOpen(false)}
                      >
                        Keep practice
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-10 rounded-sm"
                      onClick={() => setSkipConfirmOpen(true)}
                    >
                      Skip practice
                    </Button>
                  )
                ) : null}
                {practiceSkipped && !isPracticeComplete(practiceState) ? (
                  <p className="text-xs text-muted-foreground" role="status">
                    Practice skipped. Complete the technical checks, then begin the assessed section.
                  </p>
                ) : null}
              </div>
            </div>
            {deviceEligibility === null ? (
              <div className="flex min-h-40 items-center justify-center border border-border bg-card p-5 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Checking device compatibility…
              </div>
            ) : deviceEligibility.supported ? (
              renderPractice(readiness.practice, practiceState, setPracticeState, readiness.media)
            ) : (
              <div
                className="border border-destructive/40 bg-destructive/10 p-5"
                role="alert"
              >
                <div className="flex gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
                  <div>
                    <h3 className="font-semibold">This device cannot run an assessment</h3>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      {deviceEligibility.detail} Practice and assessed content remain locked on this device.
                    </p>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      No assessed attempt has started. Open this session on a desktop or laptop and reload the page.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>}
          {preparationStage === 5 && <section aria-labelledby="assessed-welcome-title" className="border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Assessed section</p>
            <h2 ref={stageHeadingRef} tabIndex={-1} id="assessed-welcome-title" className="mt-2 text-xl font-semibold">Ready for the assessed section</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">Your practice workspace is separate from this attempt. The assessed workspace starts with fresh entries after you confirm that you are ready.</p>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">Check your device and connection here. The assessed timer starts when the attempt opens.</p>
          </section>}
        </div>

        {preparationStage === 5 && <aside className="min-w-0 space-y-4 lg:sticky lg:top-5 lg:self-start lg:max-h-[calc(100vh-2.5rem)] lg:overflow-y-auto" aria-label="Readiness status">
          <section className="border border-border bg-card">
            <div className="border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold">Technical readiness</h2>
            </div>
            <div className="divide-y divide-border">
              {technicalChecks.map(({ label, detail, ready, icon: Icon, action }) => (
                <div key={label} className="p-4">
                  <div className="flex items-start gap-3">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{label}</p>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{detail}</p>
                    </div>
                    <span className={ready ? "text-primary" : "text-muted-foreground"} aria-label={ready ? "Ready" : "Not ready"}>
                      {ready ? <Check className="h-4 w-4" aria-hidden="true" /> : "—"}
                    </span>
                  </div>
                  {action && !ready ? (
                    <Button type="button" variant="outline" size="sm" className="mt-3 min-h-10 w-full rounded-sm" onClick={action}>
                      Play test tone
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          <section className="border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Assessed section
            </h2>
            <ul className="mt-3 space-y-2 text-xs leading-5 text-muted-foreground">
              {readiness.requirements.map((item) => <li key={item}>• {item}</li>)}
            </ul>
            {deviceEligibility?.supported && !practiceComplete ? (
              <p className="mt-4 flex gap-2 border border-warning/40 bg-warning/10 p-3 text-xs leading-5 text-foreground">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                Complete or skip practice to unlock the assessment. Technical readiness is still required.
              </p>
            ) : null}
            {deviceEligibility && !deviceEligibility.supported ? (
              <p className="mt-4 flex gap-2 border border-destructive/40 bg-destructive/10 p-3 text-xs leading-5 text-foreground" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                Assessment launch is unavailable on mobile and tablet devices.
              </p>
            ) : null}
            {launchError ? (
              <div className="mt-4 space-y-3" role="alert">
                <p className="text-sm text-destructive">{launchError}</p>
                {/locked|interrupted/i.test(launchError) ? (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      className="min-h-10 px-4 rounded-sm text-xs"
                      onClick={() => { window.location.href = "/candidate-dashboard"; }}
                    >
                      Exit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-10 px-4 rounded-sm text-xs"
                      onClick={() => { window.location.href = "/candidate-dashboard/help-support"; }}
                    >
                      Open support
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-10 w-full rounded-sm"
                    onClick={() => void begin()}
                    disabled={!readyToBegin || launching}
                  >
                    Retry launch
                  </Button>
                )}
              </div>
            ) : null}
            <Button
              type="button"
              size="lg"
              className="mt-4 min-h-12 w-full rounded-sm"
              disabled={!readyToBegin || launching}
              onClick={() => setStartConfirmOpen(true)}
            >
              {launching ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <LockKeyhole className="h-4 w-4" aria-hidden="true" />}
              {launching ? "Starting securely…" : "Begin assessed section"}
            </Button>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {readiness.support.label}: <a className="underline underline-offset-4" href={`mailto:${readiness.support.email}`}>{readiness.support.email}</a>
            </p>
          </section>
        </aside>}
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap gap-3 px-5 pb-8 sm:px-8">
        {preparationStage > 0 && <Button type="button" variant="outline" className="min-h-11" onClick={() => setPreparationStage((preparationStage - 1) as 0 | 1 | 2 | 3 | 4 | 5)}>Back</Button>}
        {preparationStage < 5 && <Button type="button" className="min-h-11 max-w-full whitespace-normal text-center" onClick={() => setPreparationStage((preparationStage + 1) as 0 | 1 | 2 | 3 | 4 | 5)}>{["Continue to instructions", "Explore the workspace", "Continue to practice welcome", "Open practice workspace", "Continue to assessed welcome"][preparationStage]}</Button>}
      </div>
      <AlertDialog open={startConfirmOpen} onOpenChange={setStartConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ready to begin the assessed section?</AlertDialogTitle>
            <AlertDialogDescription>The assessed attempt starts when you select Yes. Your practice entries will not carry over.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back to preparation</AlertDialogCancel>
            <AlertDialogAction onClick={() => void begin()} disabled={!readyToBegin || launching}>Yes, begin</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
