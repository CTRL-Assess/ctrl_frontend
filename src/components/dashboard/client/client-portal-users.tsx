"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useClientPortal } from "@/context/client-portal-provider";
import { areaLabel, CLIENT_AREAS, CLIENT_PRESETS, type ClientArea, sameAreas, toggleArea } from "@/lib/client/areas";
import { cn } from "@/lib/utils";
import type { ClientPortalUser } from "@/types/client-portal";

/** "Billing, Agreement", or what's missing for someone who has nearly everything. */
export function accessText({ areas, isOwner, invited }: ClientPortalUser) {
  const missing = CLIENT_AREAS.filter(({ key }) => !areas.includes(key));
  if (missing.length === 0) return "Everything";
  if (isOwner) {
    if (invited) return "Everything, once they switch on final candidates";
    return `Everything except ${missing.map(({ label }) => label.toLowerCase()).join(" and ")}`;
  }
  return areas.map(areaLabel).join(", ");
}

/** Quick starting points. The tick boxes underneath show, and can change, what each one means. */
export function Presets({
  areas,
  had = [],
  onChoose,
  onCustom,
  children,
}: {
  /** Null when something other than a preset is chosen. */
  areas: readonly ClientArea[] | null;
  had?: readonly ClientArea[];
  onChoose: (areas: ClientArea[]) => void;
  /** They want their own mix. What's ticked stays as it is. */
  onCustom?: () => void;
  children?: React.ReactNode;
}) {
  const canGive = useCanGive(had);
  const label = useId();
  const group = useRef<HTMLDivElement>(null);
  const [custom, setCustom] = useState(false);
  const preset = areas && CLIENT_PRESETS.find((one) => sameAreas(areas, one.areas));
  const isCustom = areas !== null && (custom || (areas.length > 0 && !preset));
  return (
    <div className="space-y-2">
      <p id={label} className="font-semibold">Start with</p>
      <div ref={group} role="group" aria-labelledby={label} className={cn("grid gap-2", children ? "grid-cols-6 [&>*:nth-child(-n+3)]:col-span-2 [&>*:nth-child(n+4)]:col-span-3" : "grid-cols-2")}>
        {CLIENT_PRESETS.map((one) => (
          <PresetButton
            key={one.label}
            pressed={!isCustom && one === preset}
            disabled={!one.areas.every(canGive)}
            onClick={() => {
              setCustom(false);
              onChoose([...one.areas]);
            }}
          >
            {one.label}
          </PresetButton>
        ))}
        {children}
        <PresetButton
          pressed={isCustom}
          onClick={() => {
            setCustom(true);
            onCustom?.();
            // The tick boxes may only just have come back.
            requestAnimationFrame(() => group.current?.closest("form")?.querySelector<HTMLElement>('[data-areas] [role="checkbox"]:not(:disabled)')?.focus());
          }}
        >
          Custom
        </PresetButton>
      </div>
    </div>
  );
}

export function PresetButton({
  pressed,
  ...props
}: { pressed: boolean } & React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn("h-10 px-3.5", pressed && "border-primary bg-primary/10")}
      aria-pressed={pressed}
      {...props}
    />
  );
}

/** Nobody can give out what they don't have, but anything can be left as it was. */
function useCanGive(had: readonly ClientArea[]) {
  const { access, can } = useClientPortal();
  return (area: ClientArea) => access?.isOwner || can(area) || had.includes(area);
}

export function AreaChoices({
  areas,
  had,
  only,
  onChange,
}: {
  areas: readonly ClientArea[];
  had: readonly ClientArea[];
  only?: readonly ClientArea[];
  onChange: (areas: ClientArea[]) => void;
}) {
  const canGive = useCanGive(had);
  const id = useId();
  const shown = CLIENT_AREAS.filter(({ key }) => !only || only.includes(key));
  return (
    <fieldset data-areas="" className="space-y-1">
      <legend className="font-semibold">Can open</legend>
      {shown.map(({ key, label, description }) => (
        <div key={key} className="flex items-start gap-3 border-b border-border py-3 last:border-0">
          <Checkbox
            id={`${id}-${key}`}
            aria-describedby={`${id}-${key}-text`}
            className="mt-0.5 h-5 w-5"
            checked={areas.includes(key)}
            disabled={!canGive(key)}
            onCheckedChange={(on) => onChange(toggleArea(areas, key, on === true))}
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <Label htmlFor={`${id}-${key}`} className="block cursor-pointer text-[0.9375rem] font-semibold">
              {label}
            </Label>
            <p id={`${id}-${key}-text`} className="text-[0.875rem] text-muted-foreground">
              {description}
            </p>
          </div>
        </div>
      ))}
      <p className="pt-1 text-[0.875rem] text-muted-foreground">
        {shown.every(({ key }) => canGive(key))
          ? "Everyone can open Support."
          : "You can only give access you have yourself. Everyone can open Support."}
      </p>
    </fieldset>
  );
}
