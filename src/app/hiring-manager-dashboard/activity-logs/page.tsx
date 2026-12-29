"use client";

import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BriefPanel, briefPanelQuietClass } from "@/components/dashboard/brief/brief-panel";
import { BriefCard, BriefEmpty, BriefLoading } from "@/components/dashboard/brief/brief-ui";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { downloadCsv } from "@/lib/export-csv";

type AuditLogRow = {
  id?: string;
  documentId?: string;
  actorUserId: string;
  actorRole: string;
  actionType: string;
  resource: string;
  occurredAt: string;
  actorDisplayName?: string;
  resourceDisplayName?: string | null;
  summary?: string;
};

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
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/hiring-manager/audit-logs", { cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json().catch(() => ({}))) as {
          data?: AuditLogRow[];
          error?: string;
        };
        if (!response.ok) throw new Error(body.error || "We couldn't load the activity log");
        if (!cancelled) setLogs(body.data ?? []);
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : "We couldn't load the activity log"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
      <BriefPanel title="Activity log" lead="What's happened in your campaigns, newest first.">
        <div className="space-y-2">
          <Label htmlFor="hm-activity-search" className="text-[1rem] font-semibold">Find something</Label>
          <Input
            id="hm-activity-search"
            type="search"
            className="h-12 text-[1.0625rem]"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, action or campaign"
          />
          <p className="text-muted-foreground" aria-live="polite">
            {loading ? "Loading…" : `Showing ${filtered.length} of ${logs.length}`}
          </p>
        </div>
        <button type="button" className={briefPanelQuietClass} disabled={filtered.length === 0} onClick={exportAuditCsv}>
          Download as a spreadsheet
        </button>
      </BriefPanel>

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
              <h2 className="text-[1.125rem] font-semibold">{day}</h2>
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
