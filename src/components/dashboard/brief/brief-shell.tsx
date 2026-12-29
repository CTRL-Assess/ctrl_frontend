"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Menu, Search } from "lucide-react";
import { AuthProvider } from "@/components/auth/auth-provider";
import { columnIconButton, LeftColumn, PortalMark, type Display } from "@/components/dashboard/brief/left-column";
import { PortalPageProvider } from "@/components/dashboard/brief/page-header";
import { PortalSearch } from "@/components/dashboard/brief/portal-search";
import { PortalEqualityNudge } from "@/components/dashboard/portal/portal-equality-nudge";
import { PortalMfaNudge } from "@/components/dashboard/portal/portal-mfa-nudge";
import { useLeaveOnRoleChange } from "@/components/dashboard/portal/portal-role-switcher";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAccessibilitySettings } from "@/hooks/use-accessibility-settings";
import { useColumnSize, type ColumnSize } from "@/hooks/use-column-size";
import { HM_PRELOAD, usePortalPreload, type PortalToPreload } from "@/hooks/use-portal-preload";
import { usePortalMinuteCheck, usePortalRefresh, type PortalRefresh } from "@/hooks/use-portal-refresh";
import { HM_MAIN_NAV, type HmNavItem } from "@/lib/hm-nav";
import { cn } from "@/lib/utils";

type PortalName = "hiring-manager" | "client";

/** Colours the whole document, because menus and dialogs open outside the page. */
export function useBriefColours(portal: PortalName = "hiring-manager") {
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.ctrlPortal = portal;
    return () => {
      delete dataset.ctrlPortal;
    };
  }, [portal]);
}

export type ColumnProps = {
  /** Null in the phone menu, which has one size. */
  size: ColumnSize | null;
  onToggle?: () => void;
  onSearch: () => void;
  /** Closes the phone menu when they choose something. */
  onGo?: () => void;
  display: Display;
};

/** A navy column beside the page, or a bar across the top on a phone. Each portal brings its own column and search. */
export function PortalFrame({ portal, home, bar, menuAbout, refresh, preload, column, search: searchBox, children }: {
  portal: PortalName;
  home: string;
  /** The pages across the top on a phone. */
  bar: readonly HmNavItem[];
  /** What the phone menu holds, for screen readers. */
  menuAbout: string;
  refresh: PortalRefresh;
  /** Pass the same one each time. */
  preload: PortalToPreload;
  column: (props: ColumnProps) => ReactNode;
  search: (props: { open: boolean; onOpenChange: (open: boolean) => void }) => ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { size, toggle } = useColumnSize();
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const display = useAccessibilitySettings({ enabled: true, portal: true });
  useBriefColours(portal);
  useLeaveOnRoleChange();
  usePortalMinuteCheck(refresh);
  usePortalPreload(preload);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        setSearching((open) => !open);
      } else if (key === "b") {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const search = () => {
    setMenuOpen(false);
    setSearching(true);
  };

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
            {column({ size, onToggle: toggle, onSearch: search, display })}
          </div>
        </div>

        <div className="brief-panel sticky top-0 z-30 flex items-center gap-0.5 px-2 py-1.5 min-[860px]:hidden print:hidden">
          <PortalMark href={home} className="max-[430px]:hidden" />
          <nav aria-label="Main" className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
            {bar.map((item) => {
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
          <button type="button" onClick={search} aria-label="Search" className={cn(columnIconButton, "h-11 w-9 shrink-0")}><Search className="h-5 w-5" aria-hidden="true" /></button>
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Menu" aria-haspopup="dialog" className={cn(columnIconButton, "h-11 w-9 shrink-0")}><Menu className="h-5 w-5" aria-hidden="true" /></button>
        </div>

        <main id="main-content" tabIndex={-1} className="min-w-0 focus:outline-none">
          <div className="mx-auto w-full max-w-[84rem] px-4 pb-16 pt-5 sm:px-6 min-[1100px]:px-8 min-[1100px]:pt-7 print:max-w-none print:p-0">
            {/* On every page this got in the way of the work. */}
            {pathname.replace(/\/+$/, "") === home ? <PortalMfaNudge /> : null}
            <div className="print:hidden"><PortalEqualityNudge /></div>
            {children}
          </div>
        </main>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="brief-panel w-[20rem] max-w-[88vw] border-0 p-0 [&>button]:right-2 [&>button]:top-3">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">{menuAbout}</SheetDescription>
          {column({ size: null, onSearch: search, onGo: () => setMenuOpen(false), display })}
        </SheetContent>
      </Sheet>
      {searchBox({ open: searching, onOpenChange: setSearching })}
    </PortalPageProvider>
  );
}

function HiringManagerFrame({ children }: { children: ReactNode }) {
  return (
    <PortalFrame
      portal="hiring-manager"
      home="/hiring-manager-dashboard"
      bar={HM_MAIN_NAV}
      menuAbout="Pages, campaigns and your account."
      refresh={usePortalRefresh()}
      preload={HM_PRELOAD}
      column={(props) => <LeftColumn {...props} />}
      search={(props) => <PortalSearch {...props} />}
    >
      {children}
    </PortalFrame>
  );
}

/** The hiring manager portal: a navy column beside the page. */
export function BriefShell({ children }: ComponentPropsWithoutRef<"div">) {
  return (
    <AuthProvider>
      <HiringManagerFrame>{children}</HiringManagerFrame>
    </AuthProvider>
  );
}
