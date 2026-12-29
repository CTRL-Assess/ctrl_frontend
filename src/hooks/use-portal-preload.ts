"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Gets a portal's own data ready for a page, as well as the page itself. Touching means not a mouse. */
export type PortalPagePreload = (pathname: string, link: HTMLAnchorElement, touching: boolean) => void;

/** Long enough that moving the mouse across the page doesn't load everything it passes. */
const PAUSE = 80;

/**
 * Gets a page ready while someone's pointer or keyboard is on its link, so it
 * opens at once when they choose it. Covers every link in the portal, which is
 * every address under `home`. Lists turn off Next's own preloading, which asks
 * for every row on the screen.
 */
export function usePortalPreload(home: string, mainNav: readonly { href: string }[], getPageReady?: PortalPagePreload) {
  const router = useRouter();

  useEffect(() => {
    let timer = 0;
    let on: HTMLAnchorElement | null = null;

    const getReady = (link: HTMLAnchorElement, touching: boolean) => {
      const { pathname, search } = new URL(link.href);
      if (pathname === window.location.pathname) return;
      router.prefetch(pathname + search);
      getPageReady?.(pathname, link, touching);
    };
    const stop = () => {
      window.clearTimeout(timer);
      on = null;
    };
    const linkAt = ({ target }: Event) => (target instanceof Element ? target.closest<HTMLAnchorElement>(`a[href^="${home}"]`) : null);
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
  }, [router, home, getPageReady]);

  // The main pages are always one click away.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const { href } of mainNav) if (href !== window.location.pathname) router.prefetch(href);
    }, 1_500);
    return () => window.clearTimeout(timer);
  }, [router, mainNav]);
}
