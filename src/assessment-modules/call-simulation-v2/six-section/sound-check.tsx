"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { playSoundCheck, SOUND_CHECK } from "./copy";

/**
 * "Check my sound": a short test tone that never starts or touches a call.
 * The button sits in a row of actions; its status line goes below the row.
 */
export function useSoundCheck(disabled = false) {
  const [status, setStatus] = useState("");
  return {
    button: (
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        disabled={disabled}
        onClick={() => void playSoundCheck().then((ok) => setStatus(ok ? SOUND_CHECK.playing : SOUND_CHECK.failed))}
      >
        {SOUND_CHECK.label}
      </Button>
    ),
    status: <p role="status" className="mt-2 text-sm text-muted-foreground empty:hidden">{status}</p>,
  };
}
