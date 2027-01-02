"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AccessibilityDropdown } from "@/components/accessibility/accessibility-dropdown";
import { AuthBrandingPane } from "@/components/auth/auth-branding-pane";
import { authLinkClassName } from "@/components/auth/auth-surface";
import { RoleChoices } from "@/components/auth/role-choices";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useAccessibilitySettings } from "@/hooks/use-accessibility-settings";
import { setOpensFirst, switchRole, useMyRoles } from "@/lib/auth/my-roles";
import { cn } from "@/lib/utils";

/** Each role goes to its own home from here. */
const HOME = "/dashboard";

/** After signing in, for people with several roles who haven't chosen a default. */
export default function ChoosePortalPage() {
  const { settings, updateSettings, resetSettings, themeClassName } = useAccessibilitySettings();
  const { roles, current, load } = useMyRoles();
  const [chosen, setChosen] = useState<string | null>(null);
  const [always, setAlways] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const find = useCallback(async () => {
    setError(null);
    try {
      await load();
      // Someone who came back to this page with one role has nothing to choose.
      if (useMyRoles.getState().roles.length < 2) window.location.replace(HOME);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }, [load]);
  useEffect(() => void find(), [find]);

  // They're already signed in to the first role they were given.
  const value = chosen ?? current ?? roles[0]?.id ?? "";
  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      if (always) await setOpensFirst(value);
      if (value !== current) await switchRole(value);
      window.location.assign(HOME);
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };

  const ready = roles.length > 1;
  return (
    <div className={cn("ctrl-landing-page relative flex min-h-[100svh] w-full bg-background text-foreground", themeClassName)}>
      <AuthBrandingPane />
      <main className="relative flex w-full flex-col justify-center px-6 py-12 lg:w-1/2 lg:px-12 xl:px-24">
        <div className="absolute right-6 top-6 z-50 lg:right-8 lg:top-8">
          <AccessibilityDropdown settings={settings} updateSettings={updateSettings} resetSettings={resetSettings} />
        </div>
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-10 flex justify-center lg:hidden">
            <Link href="/" aria-label="CTRL home"><BrandLogo layout="stacked" className="h-16 w-[7.125rem]" /></Link>
          </div>
          <div className="mb-8 space-y-2">
            <h1 className="text-balance font-display text-3xl font-semibold tracking-tight">Where do you want to go?</h1>
            <p className="text-pretty text-sm leading-6 text-muted-foreground">You have more than one role. You can switch at any time from your account menu.</p>
          </div>
          {ready ? (
            <form
              className="space-y-6"
              onSubmit={(event) => {
                event.preventDefault();
                void open();
              }}
            >
              <RoleChoices label="Where do you want to go?" roles={roles} value={value} disabled={busy} onChange={setChosen} />
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-6">
                <Checkbox className="mt-1" checked={always} disabled={busy} onCheckedChange={(on) => setAlways(on === true)} />
                <span>
                  Always open this when I sign in
                  <span className="block text-muted-foreground">You can change this in your profile.</span>
                </span>
              </label>
              <Button type="submit" className="h-12 w-full rounded-xl" disabled={busy}>{busy ? "Opening…" : "Continue"}</Button>
            </form>
          ) : error ? null : (
            <p role="status" className="text-sm text-muted-foreground">Loading your roles…</p>
          )}
          {error ? <p role="alert" className="mt-5 text-sm text-destructive">{error}</p> : null}
          {error && !ready ? (
            <div className="mt-5 flex flex-wrap items-center gap-4 text-sm">
              <Button type="button" variant="outline" className="h-11" onClick={() => void find()}>Try again</Button>
              <Link href="/auth/login" className={authLinkClassName}>Sign in again</Link>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
