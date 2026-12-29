"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFirstDraw } from "@/hooks/use-first-draw";
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { PageHeader, headerQuietClass } from "@/components/dashboard/brief/page-header";
import { BriefCard, BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { downloadCsv } from "@/lib/export-csv";
import { lastActivityLog, loadActivityLog, type AuditLogRow } from "@/lib/hiring-manager/activity-log";

const ACTIVITY_DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Newest first, under the day it happened. */
function byDay(logs: AuditLogRow[]) {
  const days = new Map<string, AuditLogRow[]>();
  for (const log of [...logs].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))) {
    const day = DAY.format(new Date(log.occurredAt));
    const same = days.get(day);
    if (same) same.push(log);
    else days.set(day, [log]);
  }
  return [...days];
}

function Entry({ log }: { log: AuditLogRow }) {
  const about = [log.resourceDisplayName, log.actorDisplayName ? `By ${log.actorDisplayName}` : null].filter(Boolean).join(". ");
  return (
    <li className="flex items-start justify-between gap-5 border-b border-border py-3.5 last:border-b-0">
      <div className="min-w-0">
        <p className="break-words font-semibold">{log.summary || log.actionType}</p>
        {about ? <p className="break-words text-muted-foreground">{about}</p> : null}
      </div>
      <time className="shrink-0 tabular-nums text-muted-foreground" dateTime={log.occurredAt}>{TIME.format(new Date(log.occurredAt))}</time>
    </li>
  );
}

export default function HiringManagerActivityLogsPage() {
  const firstDraw = useFirstDraw();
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

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return logs;
    return logs.filter((log) =>
      [log.actorDisplayName, log.actionType, log.resourceDisplayName, log.summary]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalized)
    );
  }, [logs, query]);

  const exportAuditCsv = () => {
    downloadCsv(
      `hm-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ["When", "Who", "Action", "Record", "Summary"],
      filtered.map((log) => [
        ACTIVITY_DATE_FORMAT.format(new Date(log.occurredAt)),
        log.actorDisplayName ?? log.actorUserId,
        log.actionType,
        log.resourceDisplayName ?? log.resource,
        log.summary ?? "",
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
          {byDay(filtered).map(([day, entries]) => (
            <section key={day} aria-label={day}>
              <h2 className="font-semibold">{day}</h2>
              <ol className="mt-1">
                {entries.map((log) => <Entry key={log.documentId ?? log.id ?? `${log.actionType}-${log.occurredAt}`} log={log} />)}
              </ol>
            </section>
          ))}
        </BriefCard>
      )}
    </>
  );
}
