"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/** A sun that can turn into a moon: the bite slides over it and the rays shrink away. */
function Orb({ className }: { className: string }) {
  const bite = useId();
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" stroke="none">
      <mask id={bite}>
        <rect width="24" height="24" fill="#fff" />
        <circle className="ctrl-day-bite" cx="17" cy="7.5" r="6.8" fill="#000" />
      </mask>
      <g className="ctrl-day-rays" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        {RAYS.map((turn) => <path key={turn} d="M12 1.8v1.9" transform={`rotate(${turn} 12 12)`} />)}
      </g>
      <circle className="ctrl-day-body" cx="12" cy="12" r="5.2" mask={`url(#${bite})`} />
    </svg>
  );
}

/**
 * A bubble that stretches across the pill while its sun becomes a moon. It
 * follows the colours already on the page, not React, so it's right from the first paint.
 */
export function DayNightSwitch({ dark, onChange, className }: { dark: boolean; onChange: () => void; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label="Dark colours" title={dark ? "Switch to light" : "Switch to dark"} onClick={onChange} className={cn("ctrl-day-button", className)}>
      <span aria-hidden="true" className="ctrl-day">
        <Orb className="ctrl-day-mark ctrl-day-mark-sun" />
        <Orb className="ctrl-day-mark ctrl-day-mark-moon" />
        <span className="ctrl-day-bubble"><Orb className="ctrl-day-orb" /></span>
      </span>
    </button>
  );
}
