"use client";

import { useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AccessibilitySettings } from "@/hooks/use-accessibility-settings";

type Props = {
  settings: AccessibilitySettings;
  updateSettings: (patch: Partial<AccessibilitySettings>) => void;
  resetSettings: () => void;
  /** "call-simulation" uses the finalised CTRL "Display options" wording. */
  variant?: "default" | "call-simulation";
};

/**
 * Panel wording per assessment. Call Simulation follows its CTRL handover
 * (index.html#accessibility) word for word, with no reset button.
 */
const COPY = {
  default: {
    title: "Accessibility",
    intro: "Choose a comfortable display for this assessment.",
    contrast: "Display",
    highContrast: "High contrast",
    spacing: "Spacing",
    help: { contrast: null, textSize: null, spacing: null, motion: null },
    footer: "These settings stay applied during the assessment. They do not change the time allowed.",
    close: { text: "Close", label: "Close accessibility settings" },
    reset: true,
  },
  "call-simulation": {
    title: "Display options",
    intro: "Choose what feels comfortable. These options apply throughout the assessment and do not change the audio speed or the time allowed.",
    contrast: "Colour and contrast",
    highContrast: "High contrast · dark text on white",
    spacing: "Reading spacing",
    help: {
      contrast: "Soft blue provides a calm background. High contrast makes text, borders and controls more distinct.",
      textSize: "Enlarges text and controls. Your browser zoom also works.",
      spacing: "Adds space between lines and fields to make information easier to follow.",
      motion: "Removes smooth scrolling and visual transitions. Your device preference is also respected.",
    },
    footer: null,
    close: { text: "Close display options", label: "Close display options" },
    reset: false,
  },
} as const;

const KEYBOARD_HELP = "use Tab and Shift+Tab to move between controls; arrow keys to choose drop-down options; Enter or Space to activate buttons. Visible outlines show your current position. The instructions are also available as text on each welcome page. Contact your assessment organiser before starting if you need other adjustments.";

function Help({ id, text }: { id: string; text: string | null }) {
  return text ? <span id={id} className="mt-1 block text-xs font-normal leading-relaxed text-muted-foreground">{text}</span> : null;
}

export function AssessmentAccessibilityControl({ settings, updateSettings, resetSettings, variant = "default" }: Props) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const copy = COPY[variant];
  const callSimulation = variant === "call-simulation";
  const helpId = (key: keyof typeof copy.help) => (copy.help[key] ? `display-help-${key}` : undefined);
  const closeButton = (
    <button type="button" onClick={() => setOpen(false)} className={`${callSimulation ? "mt-4 min-h-11 w-full rounded-md px-3 font-medium" : "rounded px-2 py-1"} border border-border text-sm hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring`} aria-label={copy.close.label}>{copy.close.text}</button>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label="Accessibility settings"
          aria-expanded={open}
          className="fixed left-0 top-40 z-40 flex min-h-11 items-center rounded-r-lg border border-l-0 border-primary/30 bg-card px-2 py-3 text-xs font-semibold text-primary shadow-sm [writing-mode:vertical-rl] hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:top-52 sm:px-3 sm:text-sm"
        >
          Accessibility
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={8}
        collisionPadding={8}
        // Closing from inside the panel returns focus to the button that opened it.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
        aria-label={callSimulation ? copy.title : "Accessibility settings"}
        className="z-50 max-h-[min(85dvh,38rem)] w-[min(22rem,calc(100vw-4rem))] overflow-y-auto rounded-lg border-primary/25 bg-popover p-5 text-popover-foreground shadow-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div>
            <h2 className="text-lg font-semibold">{copy.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{copy.intro}</p>
          </div>
          {callSimulation ? null : closeButton}
        </div>

        <div className="mt-4 space-y-4">
          <label className="block text-sm font-medium">
            {copy.contrast}
            <select aria-describedby={helpId("contrast")} value={settings.contrast === "high" ? "high" : settings.theme === "daylight" ? "soft" : "current"} onChange={(event) => updateSettings({ contrast: event.target.value === "high" ? "high" : "default", theme: "daylight" })} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
              {!callSimulation && settings.contrast !== "high" && settings.theme !== "daylight" ? <option value="current">Current portal theme</option> : null}
              <option value="soft">Soft blue</option>
              <option value="high">{copy.highContrast}</option>
            </select>
            <Help id="display-help-contrast" text={copy.help.contrast} />
          </label>
          <label className="block text-sm font-medium">
            Text size
            <select aria-describedby={helpId("textSize")} value={settings.textSize === "100" ? "100" : settings.textSize === "130" || settings.textSize === "125" ? "130" : "115"} onChange={(event) => updateSettings({ textSize: event.target.value as AccessibilitySettings["textSize"] })} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
              <option value="100">Standard</option>
              <option value="115">Larger</option>
              <option value="130">Largest</option>
            </select>
            <Help id="display-help-textSize" text={copy.help.textSize} />
          </label>
          <label className="block text-sm font-medium">
            {copy.spacing}
            <select aria-describedby={helpId("spacing")} value={settings.lineSpacing === "default" ? "default" : "spacious"} onChange={(event) => updateSettings({ lineSpacing: event.target.value as AccessibilitySettings["lineSpacing"] })} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
              <option value="default">Standard</option>
              <option value="spacious">More space</option>
            </select>
            <Help id="display-help-spacing" text={copy.help.spacing} />
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input aria-describedby={helpId("motion")} type="checkbox" checked={settings.motion === "reduced"} onChange={(event) => updateSettings({ motion: event.target.checked ? "reduced" : "full" })} className="h-5 w-5 accent-primary" />
            Reduce motion
          </label>
          <Help id="display-help-motion" text={copy.help.motion} />
        </div>

        {copy.footer ? <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{copy.footer}</p> : null}
        {callSimulation ? (
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground"><strong>Keyboard:</strong> {KEYBOARD_HELP}</p>
        ) : null}
        {callSimulation ? closeButton : null}
        {copy.reset ? <button type="button" onClick={resetSettings} className="mt-4 min-h-11 w-full rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">Reset display settings</button> : null}
      </PopoverContent>
    </Popover>
  );
}
