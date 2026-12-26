"use client";

import { useState } from "react";
import { Database, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/components/admin/admin-portal-ui";

type SyncResult = {
  synced?: number;
  slugs?: string[];
  message?: string;
};

export function PlatformCatalogueSyncPanel() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SyncResult | null>(null);

  const runSync = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/admin/assessment/platform-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const body = (await response.json().catch(() => null)) as {
        data?: SyncResult;
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(body?.error ?? "We couldn't update the catalogue");
      }

      setResult(body?.data ?? null);
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : "We couldn't update the catalogue");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border/60 bg-card p-5">
      <AdminPageHeader
        title="Update the assessment catalogue"
        description="Reload the assessments and their content from the code. This also clears the saved copies in each portal."
        action={
          <Button onClick={() => void runSync()} disabled={loading} size="sm">
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Database className="mr-2 h-4 w-4" />
            )}
            Update from the code
          </Button>
        }
      />

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}

      {result ? (
        <div className="rounded-lg border border-success/30 bg-success/5 px-4 py-3 text-sm text-foreground">
          <p className="font-medium">Catalogue updated</p>
          {typeof result.synced === "number" ? (
            <p className="mt-1 text-muted-foreground">{result.synced} rows updated.</p>
          ) : null}
          {result.message ? (
            <p className="mt-1 text-muted-foreground">{result.message}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
