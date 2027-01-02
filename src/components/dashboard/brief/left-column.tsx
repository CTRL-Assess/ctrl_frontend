"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ComponentType, type CSSProperties, useEffect, useState, type ReactNode } from "react";
import { ChevronsUpDown, LogOut, PanelLeft, RefreshCw, Search, SlidersHorizontal, UserCircle, type LucideIcon } from "lucide-react";
import { AccessibilityDropdown, PORTAL_THEMES, type ThemeOption } from "@/components/accessibility/accessibility-dropdown";
import { DayNightSwitch } from "@/components/dashboard/brief/day-night";
import { PortalRoleSwitcher } from "@/components/dashboard/portal/portal-role-switcher";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isLightAccessibilityTheme, type useAccessibilitySettings } from "@/hooks/use-accessibility-settings";
import { useAuth } from "@/hooks/use-auth";
import { switchRole, useMyRoles } from "@/lib/auth/my-roles";
import type { ColumnSize } from "@/hooks/use-column-size";
import { usePortalRefresh } from "@/hooks/use-portal-refresh";
import { formatPortalUserLabel } from "@/lib/portal-user-label";
import { cn } from "@/lib/utils";

export type PortalNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
};

/** A number beside a link, and what it counts, for screen readers. */
export type NavCount = { value: number; label: string };

/** Another of their roles, one click away in the main menu. */
export type RoleShortcut = { id: string; label: string; icon: LucideIcon };

/** What's listed under the main menu, which differs by portal. */
export type ColumnSections = ComponentType<{ onGo?: () => void }>;

/** Its place in line when the column opens. */
export const rise = (place: number) => ({ "--rise": place }) as CSSProperties;

const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const columnRow = cn(
  "flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left text-[0.9375rem] font-medium text-muted-foreground transition-colors duration-150 hover:bg-white/[0.07] hover:text-foreground [@media(pointer:coarse)]:min-h-11",
  focus,
);
export const columnIconButton = cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-white/[0.07] hover:text-foreground", focus);

export function PortalMark({ home, className }: { home: string; className?: string }) {
  return (
    <Link href={home} aria-label="CTRL home" className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", focus, className)}>
      <img src="/assets/ctrl-mark.png" width={26} height={26} alt="" className="h-[1.625rem] w-[1.625rem] object-contain brightness-0 invert" />
    </Link>
  );
}

export function Count({ children, label }: { children: number; label?: string }) {
  return (
    <span className="ml-auto rounded-full bg-white/[0.14] px-1.5 text-[0.8125rem] font-semibold leading-5 tabular-nums text-foreground">
      {children}{label ? <span className="sr-only"> {label}</span> : null}
    </span>
  );
}

function NavLink({ item, count, onGo }: { item: PortalNavItem; count?: NavCount; onGo?: () => void }) {
  const current = item.isActive(usePathname());
  const Icon = item.icon;
  return (
    <Link href={item.href} onClick={onGo} aria-current={current ? "page" : undefined} className={cn(columnRow, current && "bg-card font-semibold text-foreground hover:bg-card")}>
      <Icon className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
      <span className="truncate">{item.label}</span>
      {count?.value ? <Count label={count.label}>{count.value}</Count> : null}
    </Link>
  );
}

/** Opens another of their roles. Every tab goes with it, as it does from the account menu. */
function RoleButton({ shortcut: { id, label, icon: Icon } }: { shortcut: RoleShortcut }) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      await switchRole(id);
    } catch (problem) {
      setError((problem as Error).message);
      setOpening(false);
    }
  };
  return (
    <>
      <button type="button" aria-disabled={opening} onClick={() => void open()} className={columnRow}>
        <Icon className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
        <span className="truncate">{opening ? "Opening…" : label}</span>
      </button>
      {error ? <p role="alert" className="px-2 pb-1 text-[0.875rem] text-destructive">{error}</p> : null}
    </>
  );
}

export function Section({ title, action, place, children }: { title: string; action?: ReactNode; place: number; children: ReactNode }) {
  return (
    <section aria-label={title} className="ctrl-column-full mt-5">
      {/* One child, so the whole area can fold. */}
      <div>
        <div className="ctrl-column-row mb-1 flex min-h-8 items-center justify-between pl-2" style={rise(place)}>
          <h2 className="text-[0.875rem] font-medium text-muted-foreground">{title}</h2>
          {action}
        </div>
        {children}
      </div>
    </section>
  );
}

function AccountMenu() {
  const { user, logout } = useAuth();
  // They may have been given one since this page loaded.
  const several = useMyRoles(({ roles }) => roles.length > 1) || user?.hasSeveralRoles;
  const name = formatPortalUserLabel(user);
  const initials = name.replace(/\(.*?\)/g, "").trim().split(/[\s@.]+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(columnRow, "text-foreground")} aria-label={`Your account, ${name}`}>
        <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.14] text-[0.75rem] font-semibold">{initials}</span>
        <span className="truncate">{name}</span>
        <ChevronsUpDown className="ctrl-column-full ml-auto h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block font-semibold">{name}</span>
          <span className="block break-all text-sm text-muted-foreground">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {several ? <PortalRoleSwitcher /> : null}
        <DropdownMenuItem asChild>
          <Link href="/profile" className="min-h-10 cursor-pointer"><UserCircle className="mr-2 h-4 w-4" aria-hidden="true" />Profile</Link>
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-10 cursor-pointer" onClick={() => void logout()}>
          <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Loads the page they're on again, whichever it is. */
function RefreshButton() {
  const { at, loading, failed, refresh } = usePortalRefresh();
  const last = at ? time.format(new Date(at)) : null;
  const said = loading ? "Updating…" : failed ? "Couldn't update" : last ? `Updated ${last}` : "Not updated yet";
  return (
    <button type="button" onClick={() => void refresh()} aria-disabled={loading} title={`${said}. Refresh this page`} className={cn(columnRow, "w-auto")}>
      <RefreshCw className={cn("h-[1.125rem] w-[1.125rem] shrink-0", loading && "motion-safe:animate-spin")} aria-hidden="true" />
      <span className="sr-only">Refresh. {said}</span>
      <span aria-hidden="true" className={cn("truncate tabular-nums", failed && !loading && "text-warning")}>
        {/* At half size there's room for the time alone. */}
        <span className="ctrl-column-full">{said}</span>
        <span className="ctrl-column-half">{failed && !loading ? "Failed" : last}</span>
      </span>
    </button>
  );
}

type Display = Pick<ReturnType<typeof useAccessibilitySettings>, "settings" | "updateSettings" | "resetSettings">;

/**
 * The menu, search and what's waiting. At half size it's the menu alone, for
 * people who want the room. Parts marked ctrl-column-full show at full size only.
 * Each portal gives its own menu and sections; this is the same for all of them.
 */
export function LeftColumn({ size, onToggle, onSearch, onGo, display, home, label, under, mainNav, moreNav, moreInPairs = false, counts, roleShortcut, Sections, themes = PORTAL_THEMES }: {
  /** Null in the phone menu, which has one size. */
  size: ColumnSize | null;
  onToggle?: () => void;
  /** Left out, there's no search. */
  onSearch?: () => void;
  /** Closes the phone menu when they choose something. */
  onGo?: () => void;
  display: Display;
  home: string;
  /** Beside the mark. Left out, the organisation they're in. */
  label?: string;
  /** A second line, under the name. */
  under?: string;
  mainNav: readonly PortalNavItem[];
  moreNav: readonly PortalNavItem[];
  /** The links at the foot sit two side by side at full size, to leave more room above. */
  moreInPairs?: boolean;
  /** By link address. */
  counts?: Partial<Record<string, NavCount>>;
  /** After the main menu. */
  roleShortcut?: RoleShortcut;
  Sections?: ColumnSections;
  /** In Accessibility. Left out, one light and one dark. */
  themes?: ThemeOption[];
}) {
  // So someone who works for two clients can see which one they're in.
  const organization = useAuth().user?.roleOrganizationName;
  const { settings, updateSettings, resetSettings } = display;
  const light = isLightAccessibilityTheme(settings.theme);
  // The server can't tell which keyboard they have.
  const [key, setKey] = useState("Ctrl ");
  useEffect(() => {
    if (/mac|iphone|ipad/i.test(navigator.platform)) setKey("⌘");
  }, []);

  return (
    <div className="flex h-full flex-col px-2.5 py-3">
      <div className="flex shrink-0 items-center gap-1">
        <PortalMark home={home} />
        <p className="ctrl-column-full min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">
          {label ?? organization ?? "CTRL"}
          {under ? <span className="block truncate text-[0.8125rem] font-medium leading-tight text-muted-foreground">{under}</span> : null}
        </p>
        {size && onToggle ? (
          <button type="button" onClick={onToggle} className={cn(columnIconButton, "ml-auto")} aria-label={size === "full" ? "Make the menu smaller" : "Make the menu bigger"} title={`${size === "full" ? "Smaller menu" : "Bigger menu"} (${key}B)`}>
            <PanelLeft className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {onSearch ? (
        <button type="button" onClick={onSearch} aria-keyshortcuts="Meta+K Control+K" className={cn(columnRow, "mt-3 shrink-0 border border-border")}>
          <Search className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
          Search
          {size ? <kbd aria-hidden="true" className="ml-auto font-sans text-[0.8125rem] font-medium">{key}K</kbd> : null}
        </button>
      ) : null}

      {/* A little room at the sides, so a focus ring isn't cut off. */}
      <div className="ctrl-fade-down -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4 pt-1">
      <nav aria-label="Main" className="mt-2 grid gap-0.5">
        {mainNav.map((item) => <NavLink key={item.href} item={item} onGo={onGo} count={counts?.[item.href]} />)}
        {roleShortcut ? <RoleButton shortcut={roleShortcut} /> : null}
      </nav>

      {Sections ? <Sections onGo={onGo} /> : null}

      </div>

      <div className="shrink-0 border-t border-border pt-2">
        <nav aria-label="More" className={cn("grid gap-0.5", moreInPairs && "ctrl-column-pairs")}>
          {moreNav.map((item) => <NavLink key={item.href} item={item} onGo={onGo} count={counts?.[item.href]} />)}
          <AccessibilityDropdown
            settings={settings}
            updateSettings={updateSettings}
            resetSettings={resetSettings}
            description=""
            themes={themes}
            trigger={<button type="button" className={columnRow}><SlidersHorizontal className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />Accessibility</button>}
          />
        </nav>
        <div className="mt-2 border-t border-border pt-2">
          <AccountMenu />
        </div>
        <div className="mt-1 flex items-center justify-between gap-1 pr-1">
          <RefreshButton />
          <DayNightSwitch dark={!light} onChange={() => updateSettings({ theme: light ? "slate" : "daylight", contrast: "default" })} className={cn("flex h-10 shrink-0 items-center rounded-full px-0.5 [@media(pointer:coarse)]:h-11", focus)} />
        </div>
      </div>
    </div>
  );
}
