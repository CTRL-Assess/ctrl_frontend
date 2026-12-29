"use client";

import { useEffect, useState } from "react";

const MINUTE = 60_000;
const UK = "Europe/London";
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: UK });
const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: UK });
const dayKey = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: UK });

/** When something opens, in plain words. No seconds and no ticking clock, so it doesn't add to the stress. */
export function opensInWords(at: string, now = Date.now()) {
  const when = new Date(at);
  const left = when.getTime() - now;
  if (Number.isNaN(left)) return "Opens soon";
  if (left <= 0) return "Opening now";
  const minutes = Math.ceil(left / MINUTE);
  if (minutes < 60) return minutes === 1 ? "Opens in 1 minute" : `Opens in ${minutes} minutes`;
  if (dayKey.format(when) === dayKey.format(new Date(now))) return `Opens at ${time.format(when)}, UK time`;
  return `Opens on ${day.format(when)} at ${time.format(when)}, UK time`;
}

/** The time now, checked once a minute. */
export function useMinute() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function OpensIn({ at }: { at: string }) {
  return <>{opensInWords(at, useMinute())}</>;
}
