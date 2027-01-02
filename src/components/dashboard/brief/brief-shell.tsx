"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { Menu, Search } from "lucide-react";
import { AuthProvider } from "@/components/auth/auth-provider";
import { columnIconButton, LeftColumn, PortalMark, type ColumnSections, type NavCount, type PortalNavItem, type RoleShortcut } from "@/components/dashboard/brief/left-column";
import { PortalPageProvider } from "@/components/dashboard/brief/page-header";
import { PortalEqualityNudge } from "@/components/dashboard/portal/portal-equality-nudge";
import { PortalMfaNudge } from "@/components/dashboard/portal/portal-mfa-nudge";
import { useLeaveOnRoleChange } from "@/components/dashboard/portal/portal-role-switcher";
import type { ThemeOption } from "@/components/accessibility/accessibility-dropdown";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAccessibilitySettings, type AccessibilityTheme } from "@/hooks/use-accessibility-settings";
import { useColumnSize } from "@/hooks/use-column-size";
import { usePortalPreload, type PortalPagePreload } from "@/hooks/use-portal-preload";
import { PortalSourceContext, usePortalMinuteCheck, type PortalSource } from "@/hooks/use-portal-refresh";
import { cn } from "@/lib/utils";

type FromSource = { counts?: Partial<Record<string, NavCount>>; roleShortcut?: RoleShortcut };

/**
 * What makes one portal's frame its own. Keep it outside the component, or in
 * useMemo, so every part stays the same from one draw to the next.
 */
export type PortalParts = {
  /** Its colours in globals.css, under html[data-ctrl-portal="…"]. */
  portal: string;
  home: string;
  mainNav: readonly PortalNavItem[];
  moreNav: readonly PortalNavItem[];
  /** The links at the foot of the column sit two side by side. */
  moreInPairs?: boolean;
  /** Loads what the column shows, says when it last did, and gives any counts and role shortcut for the menu. Called once, by the frame. */
  useSource: () => PortalSource & FromSource;
  Sections?: ColumnSections;
  /** Left out, there's no search. */
  Search?: ComponentType<{ open: boolean; onOpenChange: (open: boolean) => void }>;
  getPageReady?: PortalPagePreload;
  /** Whether this page reminds them to turn on two-step sign-in. */
  mfaNudge: (pathname: string) => boolean;
  /** For screen readers: what's in the phone menu. */
  menuDescription: string;
  /** Beside the mark. Left out, the organisation they're in. */
  label?: string;
  /** A second line, under the name. */
  under?: string;
  /** Links in the phone's top bar. Left out, the main menu. */
  phoneNav?: readonly PortalNavItem[];
  /** The phone's menu button says "Menu", for people who don't know the icon. */
  menuInWords?: boolean;
  /** In Accessibility. Left out, one light and one dark, which fade into each other. */
  themes?: ThemeOption[];
  /** For someone who hasn't chosen. Must match the start-up script in app/layout.tsx. */
  defaultTheme?: AccessibilityTheme;
  /** The column starts at full size in any window, until they choose. Must match app/layout.tsx too. */
  startFull?: boolean;
};

/** Colours the whole document, because menus and dialogs open outside the page. */
export function useBriefColours(portal: string) {
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.ctrlPortal = portal;
    return () => {
      delete dataset.ctrlPortal;
    };
  }, [portal]);
}

/** For a portal that already has AuthProvider around it. */
export function BriefFrame({ parts, children }: { parts: PortalParts; children: ReactNode }) {
  const { lastRefreshAt, load, counts, roleShortcut } = parts.useSource();
  const source = useMemo(() => ({ lastRefreshAt, load }), [lastRefreshAt, load]);
  return (
    <PortalSourceContext.Provider value={source}>
      <BriefPage parts={parts} counts={counts} roleShortcut={roleShortcut}>{children}</BriefPage>
    </PortalSourceContext.Provider>
  );
}

function BriefPage({ parts, counts, roleShortcut, children }: FromSource & { parts: PortalParts; children: ReactNode }) {
  const { portal, home, mainNav, moreNav, Sections, Search: PortalSearch, label, under, moreInPairs, themes } = parts;
  const phoneNav = parts.phoneNav ?? mainNav;
  const pathname = usePathname();
  const { size, toggle } = useColumnSize(parts.startFull);
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const display = useAccessibilitySettings({ enabled: true, saveDefault: true, portal: !themes, defaultTheme: parts.defaultTheme });
  useBriefColours(portal);
  useLeaveOnRoleChange();
  usePortalMinuteCheck();
  usePortalPreload(home, mainNav, parts.getPageReady);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key === "k" && PortalSearch) {
        event.preventDefault();
        setSearching((open) => !open);
      } else if (key === "b") {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, PortalSearch]);

  const search = PortalSearch
    ? () => {
        setMenuOpen(false);
        setSearching(true);
      }
    : undefined;
  const column = { display, home, label, under, mainNav, moreNav, moreInPairs, counts, roleShortcut, Sections, themes };

  return (
    <PortalPageProvider value={true}>
      <div className="ctrl-portal ctrl-frame min-h-screen print:block print:min-h-0">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-3 focus:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          Skip to main content
        </a>

        <div className="brief-panel hidden min-w-0 min-[860px]:block print:hidden">
          <div className="sticky top-0 h-screen overflow-hidden">
            <LeftColumn size={size} onToggle={toggle} onSearch={search} {...column} />
          </div>
        </div>

        <div className="brief-panel sticky top-0 z-30 flex items-center gap-0.5 px-2 py-1.5 min-[860px]:hidden print:hidden">
          <PortalMark home={home} className="max-[430px]:hidden" />
          <nav aria-label="Main" className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
            {phoneNav.map((item) => {
              const current = item.isActive(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center rounded-lg px-2 text-[0.9375rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    current ? "bg-card text-foreground" : "text-muted-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          {search ? <button type="button" onClick={search} aria-label="Search" className={cn(columnIconButton, "h-11 w-9 shrink-0")}><Search className="h-5 w-5" aria-hidden="true" /></button> : null}
          {parts.menuInWords ? (
            <button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" className={cn(columnIconButton, "h-11 w-auto shrink-0 gap-1.5 px-2 text-[0.9375rem] font-semibold")}><Menu className="h-5 w-5" aria-hidden="true" />Menu</button>
          ) : (
            <button type="button" onClick={() => setMenuOpen(true)} aria-label="Menu" aria-haspopup="dialog" className={cn(columnIconButton, "h-11 w-9 shrink-0")}><Menu className="h-5 w-5" aria-hidden="true" /></button>
          )}
        </div>

        <main id="main-content" tabIndex={-1} className="min-w-0 focus:outline-none">
          <div className="mx-auto w-full max-w-[84rem] px-4 pb-16 pt-5 sm:px-6 min-[1100px]:px-8 min-[1100px]:pt-7 print:max-w-none print:p-0">
            {/* On every page this got in the way of the work. */}
            {parts.mfaNudge(pathname) ? <PortalMfaNudge /> : null}
            <div className="print:hidden"><PortalEqualityNudge /></div>
            {children}
          </div>
        </main>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="brief-panel w-[20rem] max-w-[88vw] border-0 p-0 [&>button]:right-2 [&>button]:top-3">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">{parts.menuDescription}</SheetDescription>
          <LeftColumn size={null} onSearch={search} onGo={() => setMenuOpen(false)} {...column} />
        </SheetContent>
      </Sheet>
      {PortalSearch ? <PortalSearch open={searching} onOpenChange={setSearching} /> : null}
    </PortalPageProvider>
  );
}

/** A portal with the navy column beside the page. Each portal passes in its own parts. */
export function BriefShell({ parts, children }: { parts: PortalParts; children: ReactNode }) {
  return (
    <AuthProvider>
      <BriefFrame parts={parts}>{children}</BriefFrame>
    </AuthProvider>
  );
}
