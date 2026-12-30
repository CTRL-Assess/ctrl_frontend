"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AskDialog } from "@/components/dashboard/client/portal/ask-dialog";
import { Button } from "@/components/ui/button";
import { askBeforeGoingBack, askBeforeLeaving } from "@/lib/leave-page";

/** What someone would lose by leaving now, in words. */
export type Unsaved = { title: string; about: string };

/** Asks before leaving something half done. `check` goes straight ahead when there's nothing to lose. */
export function useLeaveCheck(unsaved: Unsaved | null | undefined) {
  const [asking, setAsking] = useState<{ what: Unsaved; go: () => void } | null>(null);
  const waiting = Boolean(unsaved);
  // Closing or reloading the tab. The browser uses its own words.
  useEffect(() => {
    if (!waiting) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [waiting]);

  const check = (go: () => void) => (unsaved ? setAsking({ what: unsaved, go }) : go());
  const dialog = asking ? (
    <AskDialog
      title={asking.what.title}
      about={asking.what.about}
      busy={false}
      onClose={() => setAsking(null)}
      actions={
        <>
          <Button type="button" variant="outline" className="h-10" onClick={() => { setAsking(null); asking.go(); }}>Leave</Button>
          <Button type="button" className="h-10" autoFocus onClick={() => setAsking(null)}>Keep editing</Button>
        </>
      }
    />
  ) : null;
  return { check, dialog };
}

/** Asks before the browser's Back button too, while `waiting`. */
export function useBackCheck(waiting: boolean, ask: (go: () => void) => void) {
  const latest = useRef(ask);
  latest.current = ask;
  useEffect(() => (waiting ? askBeforeGoingBack((go) => latest.current(go)) : undefined), [waiting]);
}

/** The same, for a whole page: any link away from it asks first. */
export function LeavePageCheck({ unsaved }: { unsaved: Unsaved | null }) {
  const router = useRouter();
  const { check, dialog } = useLeaveCheck(unsaved);
  const latest = useRef(check);
  latest.current = check;
  const waiting = Boolean(unsaved);
  useEffect(() => {
    if (!waiting) return;
    const done = askBeforeLeaving((go) => latest.current(go));
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const to = new URL(link.href);
      if (to.origin !== window.location.origin || to.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      latest.current(() => router.push(`${to.pathname}${to.search}${to.hash}`));
    };
    // First, before the link itself hears about it.
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      done();
    };
  }, [router, waiting]);
  return dialog;
}
