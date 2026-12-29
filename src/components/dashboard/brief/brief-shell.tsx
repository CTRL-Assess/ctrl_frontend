"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useMemo, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { ChevronDown, Contrast, LogOut, UserCircle } from "lucide-react";
import { AccessibilityDropdown } from "@/components/accessibility/accessibility-dropdown";
import { AuthProvider } from "@/components/auth/auth-provider";
import { BriefPanelSlotProvider } from "@/components/dashboard/brief/brief-panel";
import { PortalEqualityNudge } from "@/components/dashboard/portal/portal-equality-nudge";
import { PortalMfaNudge } from "@/components/dashboard/portal/portal-mfa-nudge";
import { PortalRoleSwitcher, useLeaveOnRoleChange } from "@/components/dashboard/portal/portal-role-switcher";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isLightAccessibilityTheme, useAccessibilitySettings } from "@/hooks/use-accessibility-settings";
import { useAuth } from "@/hooks/use-auth";
import { HM_MAIN_NAV, HM_MORE_NAV } from "@/lib/hm-nav";
import { formatPortalUserLabel } from "@/lib/portal-user-label";
import { cn } from "@/lib/utils";

const quietLink =
  "inline-flex min-h-11 items-center gap-2 rounded-md text-left text-[1rem] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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

function AccountMenu() {
  const { user, logout } = useAuth();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={quietLink}>
        Your account
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block font-semibold">{formatPortalUserLabel(user)}</span>
          <span className="block break-all text-sm text-muted-foreground">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user?.hasSeveralRoles ? <PortalRoleSwitcher /> : null}
        <DropdownMenuItem asChild>
          <Link href="/profile" className="min-h-11 cursor-pointer">
            <UserCircle className="mr-2 h-4 w-4" aria-hidden="true" />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 cursor-pointer" onClick={() => void logout()}>
          <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BriefFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const [below, setBelow] = useState<HTMLElement | null>(null);
  const [beside, setBeside] = useState(true);
  const slots = useMemo(() => ({ panel, below, beside }), [panel, below, beside]);
  // The same width as the grid below. Moving things, rather than only showing
  // them elsewhere, keeps the keyboard's order the same as the page's.
  useLayoutEffect(() => {
    const wide = window.matchMedia("(min-width: 860px)");
    const update = () => setBeside(wide.matches);
    update();
    wide.addEventListener("change", update);
    return () => wide.removeEventListener("change", update);
  }, []);
  // So someone who works for two clients can see which one they're in.
  const organization = useAuth().user?.roleOrganizationName;
  const { settings, updateSettings, resetSettings } = useAccessibilitySettings({ enabled: true });
  const light = isLightAccessibilityTheme(settings.theme);
  useBriefColours();
  useLeaveOnRoleChange();

  const more = (
    <div className="border-t border-border pt-4">
      {organization ? <p className="mb-1 text-[1rem] text-foreground">{organization}</p> : null}
      <div className="grid grid-cols-2 gap-x-4">
        <nav aria-label="More" className="grid content-start justify-items-start">
          {HM_MORE_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.isActive(pathname) ? "page" : undefined}
              className={cn(quietLink, item.isActive(pathname) && "text-foreground underline underline-offset-4")}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="grid content-start justify-items-start">
          <AccountMenu />
          <AccessibilityDropdown
            settings={settings}
            updateSettings={updateSettings}
            resetSettings={resetSettings}
            description="Change how the portal looks and reads."
            trigger={<button type="button" className={quietLink}>Display</button>}
          />
          <button
            type="button"
            className={quietLink}
            onClick={() => updateSettings({ theme: light ? "slate" : "daylight", contrast: "default" })}
          >
            <Contrast className="h-4 w-4" aria-hidden="true" />
            {light ? "Dark" : "Light"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <BriefPanelSlotProvider value={slots}>
      <div className="ctrl-portal min-h-screen print:min-h-0 min-[860px]:grid min-[860px]:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)] print:block">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-3 focus:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          Skip to main content
        </a>
        <div className="brief-panel print:hidden">
          <div className="flex flex-col px-6 py-6 min-[860px]:sticky min-[860px]:top-0 min-[860px]:h-screen min-[860px]:overflow-y-auto min-[860px]:px-8">
            <nav aria-label="Main" className="-mx-2.5 flex items-center">
              <Link
                href="/hiring-manager-dashboard"
                aria-label="CTRL home"
                className="mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <img src="/assets/ctrl-mark.png" width={30} height={30} alt="" className="h-[1.875rem] w-[1.875rem] object-contain brightness-0 invert" />
              </Link>
              {HM_MAIN_NAV.map((item) => {
                const current = item.isActive(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center rounded-lg px-2.5 text-[0.9875rem] font-semibold transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      current ? "bg-card text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div ref={setPanel} className="pb-2 pt-8 min-[860px]:pb-0 min-[860px]:pt-10" />
            {beside ? <div className="mt-auto pt-10">{more}</div> : null}
          </div>
        </div>
        <main id="main-content" tabIndex={-1} className="min-w-0 focus:outline-none">
          <div className="mx-auto w-full max-w-[65rem] space-y-5 px-4 py-6 sm:px-8 min-[1100px]:px-12 min-[1100px]:py-12 print:max-w-none print:p-0">
            <PortalMfaNudge />
            <PortalEqualityNudge />
            {children}
          </div>
        </main>
        {beside ? null : (
          <div className="brief-panel space-y-8 px-6 pb-8 pt-7 print:hidden">
            <div ref={setBelow} className="empty:hidden" />
            {more}
          </div>
        )}
      </div>
    </BriefPanelSlotProvider>
  );
}

/** The hiring manager portal: a navy panel beside the page. */
export function BriefShell({ children }: ComponentPropsWithoutRef<"div">) {
  return (
    <AuthProvider>
      <BriefFrame>{children}</BriefFrame>
    </AuthProvider>
  );
}
