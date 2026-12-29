"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { TabLine, tabClass, tabListClass, useGlidingLine } from "@/components/dashboard/brief/page-header";
import { cn } from "@/lib/utils";

/** Everything a campaign's Setup can have, in the order it's shown. */
const SECTIONS = [
  { id: "score", label: "Scoring" },
  { id: "hiring-managers", label: "Hiring managers" },
  { id: "assessors", label: "Assessors" },
  { id: "questions", label: "Interview questions" },
  { id: "length", label: "Interview length" },
  { id: "times", label: "Interview times" },
  { id: "delete", label: "Delete" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

type Register = (id: SectionId, element: HTMLElement) => () => void;
const SetupContext = createContext<Register | null>(null);

/** A part of Setup that the menu can go to. */
export function SetupSection({ id, children }: { id: SectionId; children: ReactNode }) {
  const register = useContext(SetupContext);
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => (element.current ? register?.(id, element.current) : undefined), [id, register]);
  return <div ref={element} id={`setup-${id}`} tabIndex={-1} className="ctrl-ping focus:outline-none">{children}</div>;
}

/** Room left above a section, so its title isn't tight against the menu. */
const GAP = 8;
const PING_MS = 1_700;

/** A menu of what's in Setup. It stays in view and marks the part they're looking at. */
export function SetupSections({ children }: { children: ReactNode }) {
  const [elements, setElements] = useState<Partial<Record<SectionId, HTMLElement>>>({});
  const register = useCallback<Register>((id, element) => {
    setElements((current) => ({ ...current, [id]: element }));
    return () => setElements(({ [id]: _gone, ...rest }) => rest);
  }, []);
  const sections = useMemo(() => SECTIONS.filter(({ id }) => elements[id]), [elements]);
  const [current, setCurrent] = useState<SectionId>("score");
  // More sections can arrive after the first, so place the line again for those too.
  const { list: menu, line } = useGlidingLine<HTMLElement>(`${current} of ${sections.length}`);
  /** What they chose stays marked until they scroll, as a short last part can't reach the top. */
  const chosen = useRef(false);

  const pinging = useRef<{ element: HTMLElement; timer: number }>();
  const stopPing = () => {
    if (!pinging.current) return;
    window.clearTimeout(pinging.current.timer);
    delete pinging.current.element.dataset.ping;
  };
  const ping = (element: HTMLElement) => {
    stopPing();
    // Read a size in between, so choosing the same one twice starts it again.
    void element.offsetWidth;
    element.dataset.ping = "";
    pinging.current = { element, timer: window.setTimeout(stopPing, PING_MS) };
  };
  useEffect(() => stopPing, []);

  const top = useCallback(() => {
    const { current: bar } = menu;
    return bar ? parseFloat(getComputedStyle(bar).top) + bar.offsetHeight + GAP : 0;
  }, [menu]);

  useEffect(() => {
    let frame = 0;
    const mark = () => {
      frame = 0;
      if (chosen.current || !sections.length) return;
      const line = top() + 40;
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const passed = sections.filter(({ id }) => elements[id]!.getBoundingClientRect().top <= line);
      setCurrent((atEnd ? sections.at(-1) : passed.at(-1) ?? sections[0])!.id);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(mark); };
    const release = () => { chosen.current = false; };
    const releases = ["wheel", "touchmove", "keydown"] as const;
    mark();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    for (const event of releases) window.addEventListener(event, release, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      for (const event of releases) window.removeEventListener(event, release);
    };
  }, [elements, sections, top]);

  const go = (event: MouseEvent, id: SectionId) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const element = elements[id]!;
    chosen.current = true;
    setCurrent(id);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.ctrlMotion === "reduced";
    window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - top(), behavior: still ? "auto" : "smooth" });
    element.focus({ preventScroll: true });
    ping(element);
  };

  return (
    <SetupContext.Provider value={register}>
      {sections.length > 1 ? (
        <nav
          ref={menu}
          aria-label="Setup"
          className={cn(tabListClass, "sticky top-14 z-20 bg-background min-[860px]:top-0")}
        >
          {sections.map(({ id, label }) => (
            <a
              key={id}
              href={`#setup-${id}`}
              aria-current={current === id ? "location" : undefined}
              data-chosen={current === id}
              onClick={(event) => go(event, id)}
              className={tabClass(current === id)}
            >
              {label}
            </a>
          ))}
          <TabLine ref={line} />
        </nav>
      ) : null}
      {children}
    </SetupContext.Provider>
  );
}
