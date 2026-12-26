"use client";

import { useCallback, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminResource, invalidateAdminResource } from "@/lib/admin-resource-cache";
import {
  AdminAlert,
  AdminEmptyState,
  AdminInlineLoading,
  AdminPageHeader,
  AdminTableShell,
} from "@/components/admin/admin-portal-ui";
import { toast } from "@/hooks/use-toast";
import { formatUkDate } from "@/lib/legal/uk-compliance";

type ErasureQueueItem = {
  documentId: string;
  email: string;
  firstName: string;
  lastName: string;
  roleType: string;
  roleName: string;
  clientName: string | null;
  erasureRequestedAt: string | null;
  erasureStatus: string;
  erasureStage?: string | null;
  erasureEvidenceHash?: string | null;
  erasureLastError?: string | null;
};

type ErasureQueueResponse = {
  data: ErasureQueueItem[];
};

/** The backend's names for each step, in the order they run, and how we show them. */
const STEPS: Record<string, string> = {
  requested: "Requested",
  holds_checked: "Holds checked",
  auth_disabled: "Sign-in turned off",
  memberships_released: "Access removed",
  domains_pseudonymized: "Personal details replaced",
  verified: "Checked",
  fulfilled: "Finished",
  failed: "Failed",
};

function stepName(step: string | null | undefined): string | undefined {
  return step ? (STEPS[step] ?? step.replace(/_/g, " ")) : undefined;
}

export default function AdminErasureRequestsPage() {
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const { data: payload, error, loading, refetch } = useAdminResource<ErasureQueueResponse>(
    "admin:erasure-requests",
    "/api/admin/erasure-requests",
    { data: [] }
  );
  const rows = payload.data ?? [];

  const handleAdvance = useCallback(
    async (userDocumentId: string) => {
      const confirmed = window.confirm(
        "Run the next steps of this deletion? This runs or retries them and keeps a record. It may not finish the whole request.",
      );
      if (!confirmed) return;
      setAdvancingId(userDocumentId);
      try {
        const response = await fetch(
          `/api/admin/erasure-requests/${encodeURIComponent(userDocumentId)}/complete`,
          { method: "POST", credentials: "same-origin" }
        );
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(typeof body.error === "string" ? body.error : "Deletion failed");
        }
        toast({
          title: "Next step done",
          description:
            body?.data?.message ??
            `Step: ${stepName(body?.data?.erasureStage) ?? "updated"}`,
        });
        invalidateAdminResource("admin:erasure-requests");
        await refetch();
      } catch (completeError) {
        toast({
          title: "We couldn't run the next step",
          description:
            completeError instanceof Error ? completeError.message : "Try again.",
          variant: "destructive",
        });
      } finally {
        setAdvancingId(null);
      }
    },
    [refetch]
  );

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Deletion requests"
        description="People with an organisation's account who asked us to delete their data. Review each request before you run its next step. It's only finished once every step has been checked."
        action={
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "motion-safe:animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      {error ? <AdminAlert tone="error">{error}</AdminAlert> : null}

      <p className="text-sm text-muted-foreground">
        Candidates&apos; own requests are dealt with automatically. Only client, hiring manager and admin
        requests show here. The steps are: {Object.values(STEPS).slice(0, 7).join(", ").toLowerCase()}.
      </p>

      <AdminTableShell>
        {loading ? (
          <AdminInlineLoading message="Loading requests…" />
        ) : rows.length === 0 ? (
          <AdminEmptyState
            icon={ShieldCheck}
            title="No deletion requests"
            description="When someone with an organisation's account asks to be deleted, you'll see it here."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Requested</TableHead>
                <TableHead>Step</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.documentId}>
                  <TableCell>
                    <div className="font-medium">
                      {row.firstName} {row.lastName}
                    </div>
                    <div className="text-xs text-muted-foreground">{row.email}</div>
                    {row.erasureLastError ? (
                      <div className="mt-1 text-xs text-destructive">{row.erasureLastError}</div>
                    ) : null}
                  </TableCell>
                  <TableCell>{row.roleName}</TableCell>
                  <TableCell>{row.clientName ?? "—"}</TableCell>
                  <TableCell>
                    {row.erasureRequestedAt
                      ? formatUkDate(row.erasureRequestedAt.slice(0, 10))
                      : "—"}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">
                      {stepName(row.erasureStage) ?? stepName(row.erasureStatus)}
                    </div>
                    {row.erasureEvidenceHash ? (
                      <div className="max-w-[10rem] truncate text-xs text-muted-foreground">
                        {row.erasureEvidenceHash}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={advancingId === row.documentId}
                      onClick={() => void handleAdvance(row.documentId)}
                    >
                      {advancingId === row.documentId
                        ? "Running…"
                        : row.erasureStage === "failed"
                          ? "Try again"
                          : "Run next step"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </AdminTableShell>
    </div>
  );
}
