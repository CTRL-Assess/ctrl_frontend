"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type CSSProperties, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronsUpDown, LogOut, PanelLeft, Plus, RefreshCw, Search, SlidersHorizontal, UserCircle } from "lucide-react";
import { AccessibilityDropdown, PORTAL_THEMES } from "@/components/accessibility/accessibility-dropdown";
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
import type { ColumnSize } from "@/hooks/use-column-size";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { usePortalRefresh, type PortalRefresh } from "@/hooks/use-portal-refresh";
import { HM_MAIN_NAV, HM_MORE_NAV, type HmNavItem } from "@/lib/hm-nav";
import { buildCandidateRows, candidateReportHref, notToldYet } from "@/lib/hiring-manager/candidate-rows";
import { formatPortalUserLabel } from "@/lib/portal-user-label";
import { cn } from "@/lib/utils";

const CAMPAIGNS = "/hiring-manager-dashboard/campaigns";
const CANDIDATES = "/hiring-manager-dashboard/candidates";
/** More than this and the rest are a click away on Campaigns. */
const SHOWN = 6;

/** Its place in line when the column opens. */
export const rise = (place: number) => ({ "--rise": place }) as CSSProperties;

const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const columnRow = cn(
  "flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left text-[0.9375rem] font-medium text-muted-foreground transition-colors duration-150 hover:bg-white/[0.07] hover:text-foreground [@media(pointer:coarse)]:min-h-11",
  focus,
);
export const columnIconButton = cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-white/[0.07] hover:text-foreground", focus);

export function PortalMark({ href = "/hiring-manager-dashboard", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} aria-label="CTRL home" className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", focus, className)}>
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

export function NavLink({ item, count, counted = "to decide", onGo }: { item: HmNavItem; count?: number; /** What the count is of. */ counted?: string; onGo?: () => void }) {
  const current = item.isActive(usePathname());
  const Icon = item.icon;
  return (
    <Link href={item.href} onClick={onGo} aria-current={current ? "page" : undefined} className={cn(columnRow, current && "bg-card font-semibold text-foreground hover:bg-card")}>
      <Icon className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
      <span className="truncate">{item.label}</span>
      {count ? <Count label={counted}>{count}</Count> : null}
    </Link>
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

export function AccountMenu() {
  const { user, logout } = useAuth();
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
        {user?.hasSeveralRoles ? <PortalRoleSwitcher /> : null}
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
export function RefreshButton({ at, loading, failed, refresh }: PortalRefresh) {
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

export type Display = Pick<ReturnType<typeof useAccessibilitySettings>, "settings" | "updateSettings" | "resetSettings">;

/** Whose portal it is, how wide the column is, and search. */
export function ColumnTop({ home, name, under, size, onToggle, onSearch }: { home?: string; name: string; /** A second line, under the name. */ under?: string; size: ColumnSize | null; onToggle?: () => void; onSearch: () => void }) {
  // The server can't tell which keyboard they have.
  const [key, setKey] = useState("Ctrl ");
  useEffect(() => {
    if (/mac|iphone|ipad/i.test(navigator.platform)) setKey("⌘");
  }, []);
  return (
    <>
      <div className="flex shrink-0 items-center gap-1">
        <PortalMark href={home} />
        <p className="ctrl-column-full min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">
          {name}
          {under ? <span className="block truncate text-[0.8125rem] font-medium leading-tight text-muted-foreground">{under}</span> : null}
        </p>
        {size && onToggle ? (
          <button type="button" onClick={onToggle} className={cn(columnIconButton, "ml-auto")} aria-label={size === "full" ? "Make the menu smaller" : "Make the menu bigger"} title={`${size === "full" ? "Smaller menu" : "Bigger menu"} (${key}B)`}>
            <PanelLeft className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <button type="button" onClick={onSearch} aria-keyshortcuts="Meta+K Control+K" className={cn(columnRow, "mt-3 shrink-0 border border-border")}>
        <Search className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
        Search
        {size ? <kbd aria-hidden="true" className="ml-auto font-sans text-[0.8125rem] font-medium">{key}K</kbd> : null}
      </button>
    </>
  );
}

/**
 * The menu, search and what's waiting. At half size it's the menu alone, for
 * people who want the room. Parts marked ctrl-column-full show at full size only.
 */
export function LeftColumn({ size, onToggle, onSearch, onGo, display }: {
  /** Null in the phone menu, which has one size. */
  size: ColumnSize | null;
  onToggle?: () => void;
  onSearch: () => void;
  /** Closes the phone menu when they choose something. */
  onGo?: () => void;
  display: Display;
}) {
  const pathname = usePathname();
  // So someone who works for two clients can see which one they're in.
  const organization = useAuth().user?.roleOrganizationName;
  const { campaigns, campaignDetails, loadOverview, rejectionEmailsOn } = useHiringManagerPortal();
  // It stays while pages change, so pick up anything they've changed.
  useEffect(() => void loadOverview(), [loadOverview, pathname]);
  const refresh = usePortalRefresh();
  const candidates = useMemo(() => buildCandidateRows(campaignDetails), [campaignDetails]);
  const deciding = candidates.filter(({ stage }) => stage === "decide").sort((a, b) => (a.finishedAt ?? "~").localeCompare(b.finishedAt ?? "~"));
  const notTold = rejectionEmailsOn ? candidates.filter(notToldYet).length : 0;
  const open = campaigns.filter(({ status }) => status !== "Archived");
  const waitingRows = Math.min(deciding.length, 3) + (notTold ? 1 : 0);
  const campaignsAt = waitingRows ? waitingRows + 1 : 0;
  return (
    <div className="flex h-full flex-col px-2.5 py-3">
      <ColumnTop name={organization ?? "CTRL"} size={size} onToggle={onToggle} onSearch={onSearch} />

      {/* A little room at the sides, so a focus ring isn't cut off. */}
      <div className="ctrl-fade-down -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4 pt-1">
      <nav aria-label="Main" className="mt-2 grid gap-0.5">
        {HM_MAIN_NAV.map((item) => <NavLink key={item.href} item={item} onGo={onGo} count={item.href === CANDIDATES ? deciding.length : undefined} />)}
      </nav>

      {deciding.length || notTold ? (
        <Section title="Waiting for you" place={0}>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {deciding.slice(0, 3).map((candidate, index) => (
              <li key={candidate.id} className="ctrl-column-row" style={rise(index + 1)}>
                <Link prefetch={false} onClick={onGo} href={candidateReportHref(candidate)} className={cn(columnRow, "min-h-9", pathname.includes(`/candidates/${candidate.id}`) && "bg-card font-semibold text-foreground hover:bg-card")}>
                  <span className="truncate">{candidate.name}</span>
                  {candidate.overallScore === null ? null : <span className="ml-auto tabular-nums"><span className="sr-only">, overall score </span>{candidate.overallScore}</span>}
                </Link>
              </li>
            ))}
            {notTold ? <li className="ctrl-column-row" style={rise(waitingRows)}><Link onClick={onGo} href={`${CANDIDATES}?stage=rejected&outcome=not_told`} className={columnRow}><span className="truncate">Rejected, not told yet</span><Count>{notTold}</Count></Link></li> : null}
          </ul>
        </Section>
      ) : null}

      {open.length ? (
        <Section
          title="Campaigns"
          place={campaignsAt}
          action={<Link href={`${CAMPAIGNS}/create`} onClick={onGo} aria-label="Create campaign" className={cn(columnIconButton, "h-8 w-8")}><Plus className="h-4 w-4" aria-hidden="true" /></Link>}
        >
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {open.slice(0, SHOWN).map((campaign, index) => {
              const waiting = deciding.filter(({ campaignId }) => campaignId === campaign.id).length;
              const current = pathname.startsWith(`${CAMPAIGNS}/${campaign.id}`);
              return (
                <li key={campaign.id} className="ctrl-column-row" style={rise(campaignsAt + index + 1)}>
                  <Link prefetch={false} href={`${CAMPAIGNS}/${campaign.id}`} onClick={onGo} aria-current={current ? "true" : undefined} className={cn(columnRow, "min-h-9", current && "bg-card font-semibold text-foreground hover:bg-card")}>
                    <span className="truncate">{campaign.name}</span>
                    {waiting ? <Count label="to decide">{waiting}</Count> : campaign.status === "Draft" ? <span className="ml-auto text-[0.875rem]">Draft</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
          {open.length > SHOWN ? <Link href={CAMPAIGNS} onClick={onGo} style={rise(campaignsAt + SHOWN + 1)} className={cn(columnRow, "ctrl-column-row min-h-9")}>See all {open.length}</Link> : null}
        </Section>
      ) : null}

      </div>

      <ColumnFoot items={HM_MORE_NAV} onGo={onGo} display={display} refresh={refresh} />
    </div>
  );
}

/** The rest of the pages, how it looks, their account and the refresh button. */
export function ColumnFoot({ items, inPairs = false, onGo, display, refresh }: { items: readonly HmNavItem[]; /** Two side by side at full size, to leave more room above. */ inPairs?: boolean; onGo?: () => void; display: Display; refresh: PortalRefresh }) {
  const { settings, updateSettings, resetSettings } = display;
  const light = isLightAccessibilityTheme(settings.theme);
  return (
      <div className="shrink-0 border-t border-border pt-2">
        <nav aria-label="More" className={cn("grid gap-0.5", inPairs && "ctrl-column-pairs")}>
          {items.map((item) => <NavLink key={item.href} item={item} onGo={onGo} />)}
          <AccessibilityDropdown
            settings={settings}
            updateSettings={updateSettings}
            resetSettings={resetSettings}
            description=""
            themes={PORTAL_THEMES}
            trigger={<button type="button" className={columnRow}><SlidersHorizontal className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />Accessibility</button>}
          />
        </nav>
        <div className="mt-2 border-t border-border pt-2">
          <AccountMenu />
        </div>
        <div className="mt-1 flex items-center justify-between gap-1 pr-1">
          <RefreshButton {...refresh} />
          <DayNightSwitch dark={!light} onChange={() => updateSettings({ theme: light ? "slate" : "daylight", contrast: "default" })} className={cn("flex h-10 shrink-0 items-center rounded-full px-0.5 [@media(pointer:coarse)]:h-11", focus)} />
        </div>
      </div>
  );
}
