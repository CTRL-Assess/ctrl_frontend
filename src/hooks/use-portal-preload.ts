"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { HM_MAIN_NAV } from "@/lib/hm-nav";
import { loadActivityLog } from "@/lib/hiring-manager/activity-log";
import { HiringManagerPortalClientService } from "@/services/hiring-manager-portal-client.service";

const PORTAL = "/hiring-manager-dashboard";
const REPORT = new RegExp(`^${PORTAL}/candidates/([^/]+)(?:/full-report)?/?$`);
/** Long enough that moving the mouse across the page doesn't load everything it passes. */
const PAUSE = 80;

export type PortalToPreload = {
  /** Where its pages are. */
  portal: string;
  /** Always one click away. */
  main: readonly string[];
  /** Gets what a page shows, as well as the page. */
  load?: (pathname: string, link: HTMLAnchorElement, touching: boolean) => void;
};

export const HM_PRELOAD: PortalToPreload = {
  portal: PORTAL,
  main: HM_MAIN_NAV.map(({ href }) => href),
  load: (pathname, link, touching) => {
    const id = REPORT.exec(pathname)?.[1];
    // With a mouse, a name in the list opens the quick look, not the report.
    if (id && id !== "compare" && (touching || !link.closest("[data-quick-look-list]"))) {
      HiringManagerPortalClientService.preloadCandidateReport(decodeURIComponent(id));
    }
    if (pathname.startsWith(`${PORTAL}/activity`)) void loadActivityLog().catch(() => undefined);
  },
};

/**
 * Gets a page ready while someone's pointer or keyboard is on its link, so it
 * opens at once when they choose it. Covers every link in the portal.
 * Lists turn off Next's own preloading, which asks for every row on the screen.
 */
export function usePortalPreload({ portal, main, load }: PortalToPreload) {
  const router = useRouter();

  useEffect(() => {
    let timer = 0;
    let on: HTMLAnchorElement | null = null;

    const getReady = (link: HTMLAnchorElement, touching: boolean) => {
      const { pathname, search } = new URL(link.href);
      if (pathname === window.location.pathname) return;
      router.prefetch(pathname + search);
      load?.(pathname, link, touching);
    };
    const stop = () => {
      window.clearTimeout(timer);
      on = null;
    };
    const linkAt = ({ target }: Event) => (target instanceof Element ? target.closest<HTMLAnchorElement>(`a[href^="${portal}"]`) : null);
    const start = (event: Event) => {
      const link = linkAt(event);
      if (link === on) return;
      stop();
      if (!link) return;
      on = link;
      const touching = event instanceof PointerEvent && event.pointerType !== "mouse";
      timer = window.setTimeout(() => getReady(link, touching), PAUSE);
    };

    // Someone quick can click before the pause is over.
    const press = (event: PointerEvent) => {
      const link = linkAt(event);
      if (!link || event.pointerType !== "mouse" || event.button !== 0) return;
      window.clearTimeout(timer);
      getReady(link, false);
    };

    document.addEventListener("pointerover", start, { passive: true });
    document.addEventListener("pointerdown", press, { passive: true });
    document.addEventListener("focusin", start);
    // A finger that starts to scroll isn't choosing anything.
    document.addEventListener("pointercancel", stop);
    return () => {
      stop();
      document.removeEventListener("pointerover", start);
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("focusin", start);
      document.removeEventListener("pointercancel", stop);
    };
  }, [load, portal, router]);

  // The main pages are always one click away.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const href of main) if (href !== window.location.pathname) router.prefetch(href);
    }, 1_500);
    return () => window.clearTimeout(timer);
  }, [main, router]);
}
