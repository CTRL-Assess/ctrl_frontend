"use client";

import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** When the page last heard from CTRL, with a way to check again. */
export function BriefUpdated({ at, loading, onRefresh }: { at: number | null; loading: boolean; onRefresh: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 text-[0.9375rem] text-muted-foreground print:hidden">
      {at ? `Updated at ${time.format(new Date(at))}` : "Not updated yet"}
      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        className="inline-flex min-h-11 items-center gap-2 rounded-md font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        <RefreshCw className={cn("h-4 w-4", loading && "motion-safe:animate-spin")} aria-hidden="true" />
        Refresh
      </button>
    </p>
  );
}
