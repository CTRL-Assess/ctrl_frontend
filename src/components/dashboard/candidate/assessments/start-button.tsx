"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Laptop } from "lucide-react";
import { detectScreen, ReadinessChecksDialog } from "@/components/assessment/lockdown/assessment-lockdown";
import { headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { useHoldPortalRefresh } from "@/hooks/use-portal-refresh";
import { cn } from "@/lib/utils";
import { needsAudio, type AssessmentItem } from "./items";

/** Moving the window to another screen resizes it, or brings it back into focus. */
const subscribe = (change: () => void) => {
  window.addEventListener("resize", change);
  window.addEventListener("focus", change);
  return () => {
    window.removeEventListener("resize", change);
    window.removeEventListener("focus", change);
  };
};

/** Big enough for an assessment, by the same measure the checks use. */
export function useBigEnoughScreen() {
  return useSyncExternalStore(subscribe, () => detectScreen().supported, () => true);
}

export function NeedsComputer() {
  return (
    <p className="flex items-start gap-2 text-[0.9375rem] font-medium">
      <Laptop className="mt-[calc((1lh-1rem)/2)] h-4 w-4 shrink-0" aria-hidden="true" />
      You&apos;ll need a laptop or desktop computer.
    </p>
  );
}

/**
 * Opens the checks first; passing them puts the browser into fullscreen and
 * opens the assessment. Never link straight to one.
 */
export function StartButton({ item, label = item.started ? "Carry on" : "Start assessment", quiet = false }: { item: AssessmentItem; label?: string; quiet?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // New data mustn't redraw the page while they're going through the checks.
  useHoldPortalRefresh(open);
  // A row's quiet button says nothing on a small screen: the next step already says it once.
  if (!useBigEnoughScreen()) return quiet ? null : <NeedsComputer />;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(quiet ? headerQuietClass : headerMainClass, "min-h-11")}>
        {label}
        {quiet ? <span className="sr-only">: {item.title}</span> : null}
      </button>
      <ReadinessChecksDialog
        open={open}
        assessmentTitle={item.title}
        needsAudio={needsAudio(item.slug)}
        onCancel={() => setOpen(false)}
        onReady={() => {
          setOpen(false);
          router.push(item.href);
        }}
      />
    </>
  );
}
