"use client";

import { useMemo, useState } from "react";
import { BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { headerQuietClass, PageHeader } from "@/components/dashboard/brief/page-header";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type ActivityEntry, useClientActivity } from "@/hooks/use-client-activity";
import { activityActor } from "@/lib/activity-sentences";
import { ACTIVITY_TIME, activityDay } from "@/lib/client/activity";
import { downloadCsv } from "@/lib/export-csv";

const WHEN = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

/** They're newest first, and stay that way under each day. */
function byDay(entries: readonly ActivityEntry[]) {
  const days = new Map<string, ActivityEntry[]>();
  for (const entry of entries) {
    const day = activityDay(entry.log.occurredAt);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  return [...days];
}

export default function ClientActivityPage() {
  const { entries, error, retry } = useClientActivity();
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!entries || !words.length) return entries ?? [];
    return entries.filter(({ log, text }) => {
      const all = [text, log.actorDisplayName, log.actionType, log.resource, log.resourceDisplayName, activityDay(log.occurredAt), ...Object.values(log.metadataResolved ?? {})].filter(Boolean).join(" ").toLowerCase();
      return words.every((word) => all.includes(word));
    });
  }, [entries, query]);

  const download = () =>
    downloadCsv(
      `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ["When", "Who", "Action", "Record", "Record name", "Summary", "Details"],
      shown.map(({ log, text }) => [
        WHEN.format(new Date(log.occurredAt)),
        activityActor(log),
        log.actionType,
        log.resource,
        log.resourceDisplayName ?? log.resourceId ?? "",
        text,
        log.metadataResolved ? JSON.stringify(log.metadataResolved) : "",
      ]),
    );

  return (
    <>
      <PageHeader title="Activity" lead="What people have done, newest first.">
        <button type="button" className={headerQuietClass} disabled={!shown.length} onClick={download}>Download as a spreadsheet</button>
      </PageHeader>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Label htmlFor="client-activity-search" className="sr-only">Find something</Label>
        <Input id="client-activity-search" type="search" className="h-10 w-full bg-card text-[0.9375rem] sm:max-w-xs" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, day or what happened" />
        <p className="text-[0.9375rem] tabular-nums text-muted-foreground" role="status">{entries ? `Showing ${shown.length} of ${entries.length}` : ""}</p>
      </div>
      {error ? <PortalAlert className="mb-5"><p>{error}</p><Button type="button" variant="outline" className="mt-3 h-10" onClick={retry}>Try again</Button></PortalAlert> : null}
      {!entries ? (error ? null : <BriefLoading label="Loading activity…" rows={6} />)
        : shown.length ? (
          <div className="space-y-7">
            {byDay(shown).map(([day, items]) => (
              <section key={day} aria-label={day}>
                <h2 className="text-[1.0625rem] font-semibold">{day}</h2>
                <ol className="mt-1.5 border-t border-border">
                  {items.map(({ log, text }) => (
                    <li key={log.id} className="flex items-baseline justify-between gap-5 border-b border-border py-3">
                      <p className="min-w-0 break-words">{text}</p>
                      <time className="shrink-0 tabular-nums text-muted-foreground" dateTime={log.occurredAt}>{ACTIVITY_TIME.format(new Date(log.occurredAt))}</time>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        ) : (
          <BriefEmpty title={entries.length ? "Nothing matches" : "Nothing here yet"}>
            {entries.length ? "Try fewer letters, or clear the search to see everything." : "Changes to your team, candidates and account show here."}
          </BriefEmpty>
        )}
    </>
  );
}
