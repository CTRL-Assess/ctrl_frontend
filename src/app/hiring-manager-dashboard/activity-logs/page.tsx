"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFirstDraw } from "@/hooks/use-first-draw";
import { useHiringManagerPortal } from "@/hooks/use-hiring-manager-portal";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { PageHeader, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { BriefCard, BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { activityActor } from "@/lib/activity-sentences";
import { downloadCsv } from "@/lib/export-csv";
import { type ActivityEntry, type AuditLogRow, describeActivityLog, lastActivityLog, loadActivityLog } from "@/lib/hiring-manager/activity-log";

const ACTIVITY_DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** They're newest first, and stay that way under each day. */
function byDay(entries: readonly ActivityEntry[]) {
  const days = new Map<string, ActivityEntry[]>();
  for (const entry of entries) {
    const day = DAY.format(new Date(entry.log.occurredAt));
    const same = days.get(day);
    if (same) same.push(entry);
    else days.set(day, [entry]);
  }
  return [...days];
}

function Entry({ log, text, campaign }: ActivityEntry) {
  return (
    <li className="flex items-start justify-between gap-5 border-b border-border py-3.5 last:border-b-0">
      <div className="min-w-0">
        <p className="break-words font-semibold">{text}</p>
        {campaign ? <p className="break-words text-muted-foreground">{campaign}</p> : null}
      </div>
      <time className="shrink-0 tabular-nums text-muted-foreground" dateTime={log.occurredAt}>{TIME.format(new Date(log.occurredAt))}</time>
    </li>
  );
}

export default function HiringManagerActivityLogsPage() {
  const firstDraw = useFirstDraw();
  const { campaignDetails } = useHiringManagerPortal();
  const [logs, setLogs] = useState<AuditLogRow[]>(() => (firstDraw ? null : lastActivityLog()) ?? []);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(() => firstDraw || !lastActivityLog());
  const [error, setError] = useState("");

  const load = useCallback(async (quiet = false, force = true) => {
    try {
      setLogs(await loadActivityLog(force));
      setError("");
      return true;
    } catch (loadError) {
      if (!quiet) setError(loadError instanceof Error ? loadError.message : "We couldn't load the activity log");
      return false;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(false, false), [load]);
  usePortalReload((quiet) => load(quiet));

  const entries = useMemo(() => describeActivityLog(logs, campaignDetails), [campaignDetails, logs]);
  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return entries.filter(({ text, campaign }) => {
      const all = `${text} ${campaign ?? ""}`.toLowerCase();
      return words.every((word) => all.includes(word));
    });
  }, [entries, query]);

  const exportAuditCsv = () => {
    downloadCsv(
      `hm-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ["When", "Who", "Action", "Record", "Summary"],
      filtered.map(({ log, text, campaign }) => [
        ACTIVITY_DATE_FORMAT.format(new Date(log.occurredAt)),
        activityActor(log),
        log.actionType,
        campaign ?? log.resource,
        text,
      ])
    );
  };

  return (
    <>
      <PageHeader title="Activity log">
        <button type="button" className={headerQuietClass} disabled={filtered.length === 0} onClick={exportAuditCsv}>
          Download as a spreadsheet
        </button>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Label htmlFor="hm-activity-search" className="sr-only">Find something</Label>
        <Input
          id="hm-activity-search"
          type="search"
          className="h-10 w-full bg-card text-[0.9375rem] sm:max-w-xs"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name, action or campaign"
        />
        <p className="text-[0.9375rem] text-muted-foreground" aria-live="polite">
          {loading ? "Loading…" : `Showing ${filtered.length} of ${logs.length}`}
        </p>
      </div>

      {error ? <PortalAlert className="mb-5"><p>{error}</p></PortalAlert> : null}
      {loading ? (
        <BriefLoading label="Loading activity…" rows={6} />
      ) : filtered.length === 0 ? (
        error ? null : (
          <BriefEmpty title={logs.length ? "Nothing matches" : "Nothing here yet"}>
            {logs.length ? "Try fewer letters, or clear the search to see everything." : "Decisions, sessions and campaign changes show here."}
          </BriefEmpty>
        )
      ) : (
        <BriefCard className="space-y-7">
          {byDay(filtered).map(([day, items]) => (
            <section key={day} aria-label={day}>
              <h2 className="font-semibold">{day}</h2>
              <ol className="mt-1">
                {items.map((entry) => <Entry key={entry.log.documentId ?? entry.log.id ?? `${entry.log.actionType}-${entry.log.occurredAt}`} {...entry} />)}
              </ol>
            </section>
          ))}
        </BriefCard>
      )}
    </>
  );
}
