"use client";

import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AccessibilitySettings } from "@/hooks/use-accessibility-settings";

type Props = {
  settings: AccessibilitySettings;
  updateSettings: (patch: Partial<AccessibilitySettings>) => void;
  resetSettings: () => void;
};

export function AssessmentAccessibilityControl({ settings, updateSettings, resetSettings }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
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
        aria-label="Accessibility settings"
        className="z-50 max-h-[min(85dvh,38rem)] w-[min(22rem,calc(100vw-4rem))] overflow-y-auto rounded-lg border-primary/25 bg-popover p-5 text-popover-foreground shadow-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div>
            <h2 className="text-lg font-semibold">Accessibility</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choose a comfortable display for this assessment.</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded border border-border px-2 py-1 text-sm hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-label="Close accessibility settings">Close</button>
        </div>

        <div className="mt-4 space-y-4">
          <label className="block text-sm font-medium">
            Display
            <select value={settings.contrast === "high" ? "high" : settings.theme === "daylight" ? "soft" : "current"} onChange={(event) => updateSettings({ contrast: event.target.value === "high" ? "high" : "default", theme: "daylight" })} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
              {settings.contrast !== "high" && settings.theme !== "daylight" ? <option value="current">Current portal theme</option> : null}
              <option value="soft">Soft blue</option>
              <option value="high">High contrast</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            Text size
            <select value={settings.textSize === "100" ? "100" : settings.textSize === "130" || settings.textSize === "125" ? "130" : "115"} onChange={(event) => updateSettings({ textSize: event.target.value as AccessibilitySettings["textSize"] })} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
              <option value="100">Standard</option>
              <option value="115">Larger</option>
              <option value="130">Largest</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            Spacing
            <select value={settings.lineSpacing === "default" ? "default" : "spacious"} onChange={(event) => updateSettings({ lineSpacing: event.target.value as AccessibilitySettings["lineSpacing"] })} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
              <option value="default">Standard</option>
              <option value="spacious">More space</option>
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input type="checkbox" checked={settings.motion === "reduced"} onChange={(event) => updateSettings({ motion: event.target.checked ? "reduced" : "full" })} className="h-5 w-5 accent-primary" />
            Reduce motion
          </label>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">These settings stay applied during the assessment. They do not change the time allowed.</p>
        <button type="button" onClick={resetSettings} className="mt-4 min-h-11 w-full rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">Reset display settings</button>
      </PopoverContent>
    </Popover>
  );
}
