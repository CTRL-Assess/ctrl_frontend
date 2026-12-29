"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Eye, EyeOff, Link2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  copyText,
  fetchSessionAccessMaterial,
  isSecureAccessCodePlaceholder,
} from "@/lib/copy-share-links";
import { PageHeaderActions, headerMainClass, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { cn } from "@/lib/utils";

type CopiedField = "code" | "link" | null;

const REVEAL_MS = 10_000;
/** New codes are always this long, so the box is the same size shown or hidden. */
const CODE_LENGTH = 11;

const inBoxButtonClass =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60";

/**
 * Session access code + /join deep link.
 * The code stays masked until it's shown or copied, with the buttons inside its
 * box. It hides itself again after 10 seconds.
 */
export function SessionAccessShare({
  sessionId,
  accessValue,
  layout = "compact",
  invite,
  className,
}: {
  sessionId: string;
  accessValue: string;
  layout?: "compact" | "brief";
  /** Shown in place of the join link, which is still on the session's page. */
  invite?: ReactNode;
  className?: string;
}) {
  const initialPlain = isSecureAccessCodePlaceholder(accessValue)
    ? null
    : accessValue;
  const [cachedCode, setCachedCode] = useState<string | null>(initialPlain);
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(Boolean(initialPlain));
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<CopiedField>(null);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  const clearHideTimer = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const scheduleHide = () => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      setIsVisible(false);
      setCopied(null);
      hideTimerRef.current = null;
    }, REVEAL_MS);
  };

  const markCopied = (field: CopiedField) => {
    setCopied(field);
    window.setTimeout(() => setCopied(null), 2000);
  };

  const ensureMaterial = async () => {
    if (cachedCode && joinUrl) {
      return { accessCode: cachedCode, joinUrl };
    }
    setIsLoading(true);
    setError(null);
    try {
      const material = await fetchSessionAccessMaterial(sessionId);
      setCachedCode(material.accessCode);
      setJoinUrl(material.joinUrl);
      return material;
    } catch (loadError) {
      const message =
        loadError instanceof Error
          ? loadError.message
          : "We couldn't load the access code.";
      setError(message);
      throw loadError;
    } finally {
      setIsLoading(false);
    }
  };

  const reveal = () => {
    void (async () => {
      try {
        await ensureMaterial();
        setIsVisible(true);
        scheduleHide();
      } catch {
        /* error state already set */
      }
    })();
  };

  const hide = () => {
    clearHideTimer();
    setIsVisible(false);
    setCopied(null);
  };

  // Loading the code before the click keeps the copy inside the user's
  // gesture; browsers refuse clipboard writes that follow a network await.
  const prefetch = () => {
    if (cachedCode && joinUrl) return;
    void ensureMaterial().catch(() => undefined);
  };

  const copyMaterial = (field: "code" | "link") => {
    void (async () => {
      let material: { accessCode: string; joinUrl: string };
      try {
        material = await ensureMaterial();
      } catch {
        return; // ensureMaterial already set the error
      }
      if (field === "code") {
        setIsVisible(true);
        scheduleHide();
      }
      try {
        setError(null);
        await copyText(field === "code" ? material.accessCode : material.joinUrl);
        markCopied(field);
      } catch (copyError) {
        // Leave the code on screen so it can be selected by hand.
        setIsVisible(true);
        scheduleHide();
        setError(
          copyError instanceof Error ? copyError.message : String(copyError)
        );
      }
    })();
  };

  const copyCode = () => copyMaterial("code");
  const copyLink = () => copyMaterial("link");

  const displayCode = isVisible && cachedCode ? cachedCode : null;

  if (layout === "brief") {
    return (
      <div className={cn("space-y-3", className)}>
        <div>
          <h2 className="text-[1.0625rem] font-semibold">Access code</h2>
          <div className="flex min-h-12 items-center justify-between gap-3">
            <p
              className={cn(
                "min-w-0 break-all font-semibold tabular-nums leading-tight",
                displayCode && displayCode.length > 12 ? "text-[1.125rem]" : "text-[1.625rem]",
              )}
              aria-live="polite"
            >
              {displayCode ?? <><span aria-hidden="true">••••••••</span><span className="sr-only">Hidden</span></>}
            </p>
            <button
              type="button"
              onClick={isVisible ? hide : reveal}
              disabled={isLoading}
              aria-label={isVisible ? "Hide session access code" : "Reveal session access code"}
              className="min-h-10 shrink-0 rounded-md px-1 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              {isVisible ? "Hide" : "Show"}
            </button>
          </div>
          <p className="text-[0.875rem] text-muted-foreground">
            Candidates enter this on the join page.
          </p>
        </div>
        <PageHeaderActions>
          <button type="button" className={headerMainClass} onClick={copyCode} onPointerEnter={prefetch} onFocus={prefetch} disabled={isLoading}>
            {copied === "code" ? "Copied" : "Copy code"}
          </button>
          <button type="button" className={headerQuietClass} onClick={copyLink} onPointerEnter={prefetch} onFocus={prefetch} disabled={isLoading}>
            {copied === "link" ? "Link copied" : "Copy join link"}
          </button>
        </PageHeaderActions>
        {error ? <p role="alert">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="flex min-h-9 items-center gap-2 rounded-md border border-border bg-muted/30 px-3">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Code
        </span>
        <span
          className={cn(
            "whitespace-nowrap font-mono text-xs font-bold tracking-wider",
            displayCode ? "text-foreground" : "text-muted-foreground",
          )}
          style={{ minWidth: `calc(${CODE_LENGTH}ch + ${CODE_LENGTH * 0.05}em)` }}
          aria-live="polite"
        >
          {displayCode ?? <><span aria-hidden="true">{"•".repeat(CODE_LENGTH)}</span><span className="sr-only">Hidden</span></>}
        </span>
        <button
          type="button"
          onClick={isVisible ? hide : reveal}
          disabled={isLoading}
          aria-label={isVisible ? "Hide session access code" : "Reveal session access code"}
          title={isVisible ? "Hide the code" : "Show the code"}
          className={inBoxButtonClass}
        >
          {isLoading ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : isVisible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={copyCode}
          onPointerEnter={prefetch}
          onFocus={prefetch}
          disabled={isLoading}
          aria-label="Copy code"
          title="Copy the code"
          className={cn(inBoxButtonClass, "-ml-2 -mr-2")}
        >
          {copied === "code" ? <Check className="h-4 w-4 text-success" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        </button>
        <span role="status" className="sr-only">{copied === "code" ? "Code copied" : ""}</span>
      </div>
      {invite ?? (
        <Button type="button" variant="outline" onClick={copyLink} onPointerEnter={prefetch} onFocus={prefetch} disabled={isLoading} className="h-9 px-3 text-xs">
          {copied === "link" ? <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> : <Link2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
          {copied === "link" ? "Link copied" : "Copy join link"}
        </Button>
      )}
      {error ? (
        <p className="basis-full text-xs text-destructive" aria-live="polite">
          {error}
        </p>
      ) : null}
    </div>
  );
}
