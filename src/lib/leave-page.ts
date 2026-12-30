type Ask = (go: () => void) => void;
/** Set while the page has something half done on it. */
let current: Ask | null = null;

/** Asks before anything that uses `leavePage`. Call what it returns to stop. */
export function askBeforeLeaving(ask: Ask) {
  current = ask;
  return () => {
    if (current === ask) current = null;
  };
}

/** For changing page without a link, such as from search. */
export const leavePage: Ask = (go) => (current ? current(go) : go());

/** Set while Back would lose something. */
let asksBack: Ask | null = null;
/** Where the page was in the browser's history when that was set. */
let here: number | undefined;
/** How far Back or Forward went, while it's being undone. */
let undoing = 0;
/** The next move has been agreed to. */
let agreed = false;

/** Older browsers can't say. */
const place = () => (window as { navigation?: { currentEntry?: { index: number } | null } }).navigation?.currentEntry?.index;

/** Asks before the browser's Back and Forward buttons. Call what it returns to stop. */
export function askBeforeGoingBack(ask: Ask) {
  asksBack = ask;
  here = place();
  return () => {
    if (asksBack === ask) asksBack = null;
  };
}

/** For closing something by going back, when they've already chosen to. */
export function goBack() {
  agreed = true;
  window.history.back();
}

/**
 * Starts listening for Back and Forward. It has to start before Next.js does,
 * or the page has changed by the time we hear. The browser has already moved
 * by then too, so this undoes the move, asks, and moves again if they agree.
 */
export function watchBack() {
  window.addEventListener("popstate", (event) => {
    const by = undoing;
    undoing = 0;
    if (agreed || !asksBack) {
      agreed = false;
      return;
    }
    event.stopImmediatePropagation();
    if (by) {
      asksBack(() => {
        agreed = true;
        window.history.go(by);
      });
      return;
    }
    const now = place();
    undoing = here === undefined || now === undefined || now === here ? -1 : now - here;
    window.history.go(-undoing);
  });
}
