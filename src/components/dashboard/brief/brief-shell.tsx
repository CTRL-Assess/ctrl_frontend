"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Menu, Search } from "lucide-react";
import { AuthProvider } from "@/components/auth/auth-provider";
import { columnIconButton, LeftColumn, PortalMark } from "@/components/dashboard/brief/left-column";
import { PortalPageProvider } from "@/components/dashboard/brief/page-header";
import { PortalSearch } from "@/components/dashboard/brief/portal-search";
import { PortalEqualityNudge } from "@/components/dashboard/portal/portal-equality-nudge";
import { PortalMfaNudge } from "@/components/dashboard/portal/portal-mfa-nudge";
import { useLeaveOnRoleChange } from "@/components/dashboard/portal/portal-role-switcher";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAccessibilitySettings } from "@/hooks/use-accessibility-settings";
import { useColumnSize } from "@/hooks/use-column-size";
import { usePortalPreload } from "@/hooks/use-portal-preload";
import { usePortalMinuteCheck } from "@/hooks/use-portal-refresh";
import { HM_MAIN_NAV } from "@/lib/hm-nav";
import { cn } from "@/lib/utils";

/** Colours the whole document, because menus and dialogs open outside the page. */
export function useBriefColours() {
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.ctrlPortal = "hiring-manager";
    return () => {
      delete dataset.ctrlPortal;
    };
  }, []);
}

function BriefFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { size, toggle } = useColumnSize();
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const display = useAccessibilitySettings({ enabled: true, portal: true });
  useBriefColours();
  useLeaveOnRoleChange();
  usePortalMinuteCheck();
  usePortalPreload();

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
            <LeftColumn size={size} onToggle={toggle} onSearch={search} display={display} />
          </div>
        </div>

        <div className="brief-panel sticky top-0 z-30 flex items-center gap-0.5 px-2 py-1.5 min-[860px]:hidden print:hidden">
          <PortalMark className="max-[430px]:hidden" />
          <nav aria-label="Main" className="flex min-w-0 flex-1">
            {HM_MAIN_NAV.map((item) => {
              const current = item.isActive(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-lg px-2 text-[0.9375rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    current ? "bg-card text-foreground" : "text-muted-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <button type="button" onClick={search} aria-label="Search" className={cn(columnIconButton, "h-11 w-9")}><Search className="h-5 w-5" aria-hidden="true" /></button>
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Menu" aria-haspopup="dialog" className={cn(columnIconButton, "h-11 w-9")}><Menu className="h-5 w-5" aria-hidden="true" /></button>
        </div>

        <main id="main-content" tabIndex={-1} className="min-w-0 focus:outline-none">
          <div className="mx-auto w-full max-w-[84rem] px-4 pb-16 pt-5 sm:px-6 min-[1100px]:px-8 min-[1100px]:pt-7 print:max-w-none print:p-0">
            {/* On every page this got in the way of the work. */}
            {pathname.replace(/\/+$/, "") === "/hiring-manager-dashboard" ? <PortalMfaNudge /> : null}
            <div className="print:hidden"><PortalEqualityNudge /></div>
            {children}
          </div>
        </main>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="brief-panel w-[20rem] max-w-[88vw] border-0 p-0 [&>button]:right-2 [&>button]:top-3">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Pages, campaigns and your account.</SheetDescription>
          <LeftColumn size={null} onSearch={search} onGo={() => setMenuOpen(false)} display={display} />
        </SheetContent>
      </Sheet>
      <PortalSearch open={searching} onOpenChange={setSearching} />
    </PortalPageProvider>
  );
}

/** The hiring manager portal: a navy column beside the page. */
export function BriefShell({ children }: ComponentPropsWithoutRef<"div">) {
  return (
    <AuthProvider>
      <BriefFrame>{children}</BriefFrame>
    </AuthProvider>
  );
}
