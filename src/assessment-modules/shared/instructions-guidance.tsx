import {
  Accessibility,
  Ban,
  ClipboardCheck,
  ClipboardX,
  Clock3,
  GraduationCap,
  Headphones,
  Hourglass,
  Info,
  Keyboard,
  Lightbulb,
  ListChecks,
  Maximize,
  Monitor,
  MonitorOff,
  PlayCircle,
  Phone,
  Scale,
  ShieldCheck,
  Sparkles,
  SpellCheck,
  Wifi,
  Volume2,
  type LucideIcon,
} from "lucide-react";

type Point = { heading: string; paragraphs: string[]; icon: LucideIcon };

/** Headings for titled guidance ("Title: text"), matched on the title. */
const TITLE_ICONS: Array<[RegExp, LucideIcon]> = [
  [/welcome/i, Sparkles],
  [/accessib/i, Accessibility],
  [/walkthrough|video|instructions/i, PlayCircle],
  [/calls?\b/i, Phone],
  [/checking|review/i, ClipboardCheck],
  [/before you continue|audio|sound/i, Volume2],
  [/about/i, Info],
];

/** Plain sentences get a heading and icon from what they talk about. */
const TOPICS: Array<[RegExp, string, LucideIcon]> = [
  [/not expected|no prior|role knowledge|experience/i, "No experience needed", Lightbulb],
  [/cannot be|can't be|can not be|not allowed/i, "One rule to remember", Ban],
  [/exactly as shown|spelling|punctuation|capitalisation|wording|meaning remains/i, "Accuracy", SpellCheck],
  [/consider|urgency|seriousness|vulnerab/i, "What to weigh up", Scale],
  [/unscored|unmonitored/i, "Practice first", GraduationCap],
  [/listen|recorded call|audio/i, "Listening", Headphones],
  [/transition|between (assessed )?passages|break/i, "Between passages", Hourglass],
  [/timer|second|minute|countdown/i, "Timing", Clock3],
];

function toPoint(instruction: string, index: number): Point {
  const titled = instruction.match(/^([^:.!?]{2,48}):\s+([\s\S]+)$/);
  if (titled) {
    const [, heading, body] = titled;
    const icon = TITLE_ICONS.find(([pattern]) => pattern.test(heading))?.[1] ?? Info;
    return { heading, paragraphs: body.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean), icon };
  }
  if (index === 0) return { heading: "Your task", paragraphs: [instruction], icon: ListChecks };
  const topic = TOPICS.find(([pattern]) => pattern.test(instruction));
  return { heading: topic?.[1] ?? "Good to know", paragraphs: [instruction], icon: topic?.[2] ?? Info };
}

const REQUIREMENT_ICONS: Array<[RegExp, LucideIcon]> = [
  [/keyboard/i, Keyboard],
  [/network|connection|internet/i, Wifi],
  [/audio|quiet|headphone|speaker/i, Headphones],
  [/minute|hour|uninterrupted/i, Clock3],
  [/desktop|laptop|screen|monitor/i, Monitor],
];

/** Lockdown rules that apply to every assessment (see AssessmentLockdown). */
const RULES: Array<{ icon: LucideIcon; text: string }> = [
  { icon: Maximize, text: "The assessment stays in fullscreen. Leaving fullscreen pauses it." },
  { icon: MonitorOff, text: "Use one monitor only. Disconnect or switch off any extra screens." },
  { icon: Ban, text: "Switching tabs or windows during the assessed section pauses it and is recorded." },
  { icon: ClipboardX, text: "Copying, pasting and right-click menus are turned off." },
  { icon: ShieldCheck, text: "Instructions and practice are not monitored. Monitoring starts only when the assessed section opens." },
];

export function InstructionsGuidance({
  instructions,
  requirements,
}: {
  instructions: readonly string[];
  requirements: readonly string[];
}) {
  const points = instructions.map(toPoint);
  return (
    <div className="space-y-6 p-5 sm:p-6">
      <section aria-labelledby="guidance-how-title">
        <h3 id="guidance-how-title" className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          How it works
        </h3>
        <ol className={`mt-3 grid gap-3 ${points.length > 1 ? "md:grid-cols-2" : ""}`}>
          {points.map(({ heading, paragraphs, icon: Icon }, index) => (
            <li key={`${index}-${heading}`} className="flex gap-4 rounded-lg border border-border bg-background/60 p-4">
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary" aria-hidden="true">
                <Icon className="h-5 w-5" />
                <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-primary-foreground">
                  {index + 1}
                </span>
              </span>
              <div className="min-w-0">
                <h4 className="text-sm font-semibold">{heading}</h4>
                {paragraphs.map((paragraph) => (
                  <p key={paragraph} className="mt-1 text-sm leading-6 text-muted-foreground">
                    {paragraph}
                  </p>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {requirements.length > 0 ? (
          <section aria-labelledby="guidance-need-title" className="rounded-lg border border-border p-4">
            <h3 id="guidance-need-title" className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              What you&apos;ll need
            </h3>
            <ul className="mt-3 space-y-2.5">
              {requirements.map((requirement) => {
                const Icon = REQUIREMENT_ICONS.find(([pattern]) => pattern.test(requirement))?.[1] ?? Info;
                return (
                  <li key={requirement} className="flex items-center gap-3 text-sm">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-muted text-foreground" aria-hidden="true">
                      <Icon className="h-4 w-4" />
                    </span>
                    {requirement}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="guidance-rules-title" className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">
          <h3 id="guidance-rules-title" className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Assessment rules
          </h3>
          <ul className="mt-3 space-y-2.5">
            {RULES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm leading-6">
                <Icon className="mt-1 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
