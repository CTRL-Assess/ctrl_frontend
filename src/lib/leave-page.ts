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
