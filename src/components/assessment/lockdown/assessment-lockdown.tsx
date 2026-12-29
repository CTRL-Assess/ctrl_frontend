"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import {
  Check,
  Headphones,
  Loader2,
  LockKeyhole,
  Maximize2,
  Monitor,
  MonitorX,
  Network,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  detectAssessmentDevice,
  type AssessmentDeviceEligibility,
} from "@/lib/assessment-device-eligibility";

/**
 * Assessment lockdown: every assessment runs on a desktop or laptop monitor,
 * in fullscreen, from the readiness checks until submission.
 *
 * Integrity tracking is not done here. Preparation (instructions, explore,
 * practice) is locked to fullscreen but nothing is recorded: warnings and
 * integrity events start only when the assessed attempt opens, in
 * `TrackedAssessmentShell`.
 */

/** Smallest screen (CSS pixels) accepted as a desktop or laptop monitor. */
export const MIN_ASSESSMENT_SCREEN = { width: 1024, height: 640 } as const;

/**
 * Whether fullscreen is enforced. On everywhere candidates take assessments;
 * the development-only demo turns it off unless asked for lockdown.
 */
export const AssessmentLockdownPolicy = createContext({ enforceFullscreen: true });

type ScreenEligibility = { supported: boolean; detail: string };

/** Judges the screen, not the window: the assessment opens in fullscreen. */
export function detectScreen(): ScreenEligibility {
  if (typeof window === "undefined") return { supported: false, detail: "Checking your screen…" };
  const width = Math.max(window.screen.width, window.screen.height);
  const height = Math.min(window.screen.width, window.screen.height);
  const supported = width >= MIN_ASSESSMENT_SCREEN.width && height >= MIN_ASSESSMENT_SCREEN.height;
  return {
    supported,
    detail: supported
      ? `${width} × ${height} screen`
      : `This screen is ${width} × ${height}. Use a monitor of at least ${MIN_ASSESSMENT_SCREEN.width} × ${MIN_ASSESSMENT_SCREEN.height}.`,
  };
}

/**
 * Requests fullscreen and resolves once it is on, refused or unanswered:
 * some browsers and embedded views never settle the request.
 */
export async function requestAssessmentFullscreen(): Promise<boolean> {
  if (document.fullscreenElement) return true;
  await Promise.race([
    document.documentElement.requestFullscreen().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 3_000)),
  ]);
  return Boolean(document.fullscreenElement);
}

/**
 * True when the desktop spans more than one monitor. Chrome and Edge report
 * this (`screen.isExtended`); Firefox and Safari can't, so there the check is
 * best effort and passes.
 */
export function hasExtraScreens(): boolean {
  if (typeof window === "undefined") return false;
  return (window.screen as Screen & { isExtended?: boolean }).isExtended === true;
}

/** `screen` is an EventTarget in Chrome and Edge (its "change" event); not in every browser's typings. */
function screenEvents(): EventTarget | null {
  const target = window.screen as Screen & Partial<EventTarget>;
  return typeof target.addEventListener === "function" ? (target as unknown as EventTarget) : null;
}

/** Calls `listener` when a monitor is connected or removed (Chrome, Edge). Returns a cleanup. */
export function onScreensChange(listener: () => void): () => void {
  const target = screenEvents();
  target?.addEventListener("change", listener);
  return () => target?.removeEventListener("change", listener);
}

function canDetectExtraScreens(): boolean {
  return typeof window !== "undefined" && "isExtended" in window.screen;
}

function isFullscreen() {
  return typeof document !== "undefined" && Boolean(document.fullscreenElement);
}

/**
 * Wording of the audio check. A module can use its own approved sound-check
 * wording (Call Simulation: "Check my sound"); the check itself is the same.
 */
export type SoundCheckCopy = { label: string; confirmed: string };

const DEFAULT_SOUND_CHECK: SoundCheckCopy = { label: "Play test tone", confirmed: "Test tone confirmed" };

type ReadinessCheck = {
  id: string;
  label: string;
  detail: string;
  ready: boolean;
  icon: ComponentType<{ className?: string }>;
  action?: { label: string; run: () => void };
};

function useReadinessChecks(active: boolean, needsAudio: boolean, enforceFullscreen: boolean, soundCheck: SoundCheckCopy) {
  const [device, setDevice] = useState<AssessmentDeviceEligibility | null>(null);
  const [screen, setScreen] = useState<ScreenEligibility | null>(null);
  const [extraScreens, setExtraScreens] = useState(false);
  const [screensDetectable, setScreensDetectable] = useState(true);
  const [online, setOnline] = useState(true);
  const [fullscreenAvailable, setFullscreenAvailable] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [audioTesting, setAudioTesting] = useState(false);

  useEffect(() => {
    if (!active) return;
    const refresh = () => {
      setDevice(detectAssessmentDevice());
      setScreen(detectScreen());
      setExtraScreens(hasExtraScreens());
      setScreensDetectable(canDetectExtraScreens());
      setOnline(navigator.onLine);
      setFullscreenAvailable(Boolean(document.fullscreenEnabled));
    };
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    window.addEventListener("resize", refresh);
    // Fires when a monitor is connected or disconnected (Chrome, Edge).
    screenEvents()?.addEventListener("change", refresh);
    return () => {
      screenEvents()?.removeEventListener("change", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
      window.removeEventListener("resize", refresh);
    };
  }, [active]);

  const testAudio = useCallback(async () => {
    const AudioContextCtor = window.AudioContext
      ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    setAudioTesting(true);
    try {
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
    } finally {
      setAudioTesting(false);
    }
  }, []);

  const checks: ReadinessCheck[] = [
    {
      id: "device",
      label: "Desktop or laptop",
      detail: device?.detail ?? "Checking your device…",
      ready: device?.supported === true,
      icon: Monitor,
    },
    {
      id: "screen",
      label: "Monitor size",
      detail: screen?.detail ?? "Checking your screen…",
      ready: screen?.supported === true,
      icon: Monitor,
    },
    {
      id: "single-screen",
      label: "One monitor only",
      detail: extraScreens
        ? "More than one monitor is connected. Disconnect or switch off the others. This check updates by itself."
        : screensDetectable
          ? "One monitor detected"
          : "This browser can't check for extra monitors. Use one monitor only. Chrome or Edge can check this for you.",
      ready: !extraScreens,
      icon: Monitor,
    },
    {
      id: "fullscreen",
      label: "Fullscreen",
      detail: !enforceFullscreen
        ? "Not enforced in this preview"
        : fullscreenAvailable
          ? "Your browser can run the assessment in fullscreen"
          : "This browser can't go fullscreen. Use an up-to-date version of Chrome, Edge, Firefox or Safari.",
      ready: !enforceFullscreen || fullscreenAvailable,
      icon: Maximize2,
    },
    {
      id: "network",
      label: "Internet",
      detail: online ? "You're connected" : "You're not connected",
      ready: online,
      icon: Network,
    },
    ...(needsAudio
      ? [{
          id: "audio",
          label: "Sound",
          detail: audioReady ? soundCheck.confirmed : "Play a short test tone and check you can hear it",
          ready: audioReady,
          icon: Headphones,
          action: audioReady ? undefined : { label: audioTesting ? "Playing…" : soundCheck.label, run: () => void testAudio() },
        }]
      : []),
  ];

  return {
    checks,
    allReady: checks.every((check) => check.ready),
    deviceUnsupported: (device !== null && !device.supported) || (screen !== null && !screen.supported),
    checked: device !== null && screen !== null,
  };
}

const LOCKDOWN_RULES = [
  "The assessment fills your screen from now until you submit. Leaving fullscreen pauses it.",
  "Stay on this desktop or laptop, and use one monitor. You can't use a phone or tablet.",
  "Monitoring starts only when the assessed section opens. We don't monitor the instructions or practice.",
  "Once it opens, we record it if you switch tabs or windows, leave fullscreen, copy or paste.",
];

/**
 * The readiness checks, shown as a dialog before anything else. "Start
 * assessment" puts the browser into fullscreen and then calls `onReady`.
 */
export function ReadinessChecksDialog({
  open,
  assessmentTitle,
  needsAudio = false,
  onReady,
  onCancel,
  cancelLabel = "Not now",
  soundCheck = DEFAULT_SOUND_CHECK,
}: {
  open: boolean;
  assessmentTitle: string;
  needsAudio?: boolean;
  soundCheck?: SoundCheckCopy;
  onReady: () => void | Promise<void>;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  const { enforceFullscreen } = useContext(AssessmentLockdownPolicy);
  const { checks, allReady } = useReadinessChecks(open, needsAudio, enforceFullscreen, soundCheck);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const start = async () => {
    if (!allReady || starting) return;
    setStarting(true);
    setError(null);
    try {
      if (enforceFullscreen && !(await requestAssessmentFullscreen())) {
        setError("Your browser blocked fullscreen. Allow it for this site, then choose Start assessment again.");
        return;
      }
      await onReady();
    } finally {
      setStarting(false);
    }
  };

  return (
    <AlertDialog open={open}>
      <AlertDialogContent className="max-h-[calc(100vh-2rem)] max-w-xl overflow-y-auto">
        <AlertDialogHeader>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
            Checks before you start
          </p>
          <AlertDialogTitle>{assessmentTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            You take this assessment on a desktop or laptop, in fullscreen. Make sure everything
            below is ready before you start.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <ul className="divide-y divide-border rounded-md border border-border" aria-label="Checks before you start">
          {checks.map(({ id, label, detail, ready, icon: Icon, action }) => (
            <li key={id} className="flex items-start gap-3 p-3">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{label}</p>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{detail}</p>
                {action ? (
                  <Button type="button" variant="outline" size="sm" className="mt-2 min-h-9 rounded-sm" onClick={action.run}>
                    {action.label}
                  </Button>
                ) : null}
              </div>
              <span
                className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${ready ? "text-success" : "text-destructive"}`}
              >
                {ready ? <Check className="h-4 w-4" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
                {ready ? "Ready" : "Not ready"}
              </span>
            </li>
          ))}
        </ul>

        <ul className="space-y-1.5 text-xs leading-5 text-muted-foreground">
          {LOCKDOWN_RULES.map((rule) => (
            <li key={rule} className="flex gap-2">
              <LockKeyhole className="mt-1 h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
              <span>{rule}</span>
            </li>
          ))}
        </ul>

        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

        <AlertDialogFooter>
          <Button type="button" variant="outline" className="min-h-11" onClick={onCancel} disabled={starting}>
            {cancelLabel}
          </Button>
          <Button type="button" className="min-h-11" onClick={() => void start()} disabled={!allReady || starting}>
            {starting ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
            Start assessment
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DesktopOnlyScreen() {
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
      <section role="alert" className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
        <MonitorX className="mx-auto h-10 w-10 text-destructive" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold">Desktop or laptop only</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          You can&apos;t take an assessment on a phone, a tablet or a small screen. Open this link
          on a desktop or laptop with a monitor of at least {MIN_ASSESSMENT_SCREEN.width} × {MIN_ASSESSMENT_SCREEN.height} and a physical keyboard.
        </p>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">Your assessment hasn&apos;t started.</p>
        <Button asChild variant="outline" className="mt-5 min-h-11">
          <a href="/candidate-dashboard">Back to dashboard</a>
        </Button>
      </section>
    </main>
  );
}

/**
 * Wraps a whole assessment (preparation and assessed section). It blocks
 * phones, tablets and small screens, shows the readiness checks unless the
 * candidate arrived already in fullscreen, and covers the page if fullscreen
 * ends during preparation. Once the assessed attempt is open
 * (`attemptMonitored`), the attempt shell handles fullscreen exits instead,
 * because only it records them.
 */
export function AssessmentLockdown({
  assessmentTitle,
  needsAudio = false,
  attemptMonitored,
  soundCheck,
  children,
}: {
  assessmentTitle: string;
  needsAudio?: boolean;
  attemptMonitored: boolean;
  soundCheck?: SoundCheckCopy;
  children: ReactNode;
}) {
  const { enforceFullscreen } = useContext(AssessmentLockdownPolicy);
  const [device, setDevice] = useState<{ supported: boolean } | null>(null);
  const [entered, setEntered] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [extraScreens, setExtraScreens] = useState(false);

  useEffect(() => {
    const deviceCheck = detectAssessmentDevice();
    setDevice({ supported: deviceCheck.supported && detectScreen().supported });
    // Arriving from the dashboard's readiness dialog, already in fullscreen.
    if (isFullscreen()) setEntered(true);
    setFullscreen(isFullscreen());
    const update = () => setFullscreen(isFullscreen());
    const updateScreens = () => setExtraScreens(hasExtraScreens());
    updateScreens();
    document.addEventListener("fullscreenchange", update);
    screenEvents()?.addEventListener("change", updateScreens);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      screenEvents()?.removeEventListener("change", updateScreens);
    };
  }, []);

  const preparationLocked = enforceFullscreen && entered && !attemptMonitored;

  // Preparation is locked like the assessment, but silently: nothing here is
  // recorded or counted as a warning.
  useEffect(() => {
    if (!preparationLocked) return;
    const block = (event: Event) => event.preventDefault();
    document.addEventListener("contextmenu", block);
    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("paste", block);
    return () => {
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("paste", block);
    };
  }, [preparationLocked]);

  if (device === null) return null;
  if (!device.supported) return <DesktopOnlyScreen />;

  if (!entered) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <ReadinessChecksDialog
          open
          assessmentTitle={assessmentTitle}
          needsAudio={needsAudio}
          soundCheck={soundCheck}
          onReady={() => setEntered(true)}
          onCancel={() => { window.location.href = "/candidate-dashboard"; }}
          cancelLabel="Back to dashboard"
        />
      </main>
    );
  }

  return (
    <>
      {children}
      {preparationLocked && extraScreens ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="lockdown-screens-title"
          className="fixed inset-0 z-[91] grid place-items-center bg-background p-6 text-foreground"
        >
          <section className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
            <MonitorX className="mx-auto h-8 w-8 text-destructive" aria-hidden="true" />
            <h2 id="lockdown-screens-title" className="mt-4 text-xl font-semibold">Use one monitor only</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Another monitor was connected. Disconnect it or switch it off to carry on, and this
              message will go away. You haven&apos;t started yet, so nothing has been recorded.
            </p>
          </section>
        </div>
      ) : null}
      {preparationLocked && !fullscreen ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="lockdown-return-title"
          className="fixed inset-0 z-[90] grid place-items-center bg-background p-6 text-foreground"
        >
          <section className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
            <Maximize2 className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
            <h2 id="lockdown-return-title" className="mt-4 text-xl font-semibold">Go back to fullscreen</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              The assessment stays in fullscreen from start to finish. You haven&apos;t started yet,
              so nothing has been recorded.
            </p>
            <Button
              type="button"
              className="mt-5 min-h-11"
              autoFocus
              onClick={() => void requestAssessmentFullscreen()}
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              Go back to fullscreen
            </Button>
          </section>
        </div>
      ) : null}
    </>
  );
}
