"use client";

import { useSession } from "next-auth/react";
import { useState } from "react";
import {
  AdminAlert,
  AdminInlineLoading,
  AdminPageHeader,
  AdminPanel,
  AdminSectionHeader,
} from "@/components/admin/admin-portal-ui";
import { acceptedBy, AgreementText } from "@/components/dashboard/agreement-details";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import { portalToneBadge } from "@/components/dashboard/portal/portal-design-tokens";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AdminAgreement } from "@/lib/agreement";
import { invalidateAdminResource, useAdminResource } from "@/lib/admin-resource-cache";
import { hasAdminPermission } from "@/lib/auth/admin-portal-permissions";

const CACHE_KEY = "admin:agreement";
const NOTHING: AdminAgreement = { wordings: [], clients: [] };
const STATUS = {
  accepted: { label: "Accepted", tone: "active" },
  needed: { label: "Waiting for them", tone: "pending" },
  not_ready: { label: "Nothing to accept yet", tone: "draft" },
} as const;

const clientCount = (count: number) => `${count} client${count === 1 ? "" : "s"}`;

/** CTRL's agreement with its clients: the wording, and who has accepted it. */
export function ClientAgreementAdmin() {
  const { data: session } = useSession();
  const canPublish = hasAdminPermission(session?.user?.role, "agreement.publish");
  const { data, error, loading, refetch } = useAdminResource<AdminAgreement>(
    CACHE_KEY,
    "/api/admin/agreement",
    NOTHING,
  );
  const [published, setPublished] = useState<string | null>(null);
  const [current, ...earlier] = data.wordings;

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Client agreement"
        description="Every client reads and accepts the same agreement, with their own plan, price and dates above it."
        notice={
          error ? (
            <AdminAlert>{error}</AdminAlert>
          ) : published ? (
            <AdminAlert tone="info">{published}</AdminAlert>
          ) : null
        }
      />

      {loading && !current && data.clients.length === 0 ? (
        <AdminInlineLoading message="Loading the agreement…" />
      ) : (
        <>
          <section className="space-y-3" aria-labelledby="current-wording">
            <AdminSectionHeader
              title="Current wording"
              titleId="current-wording"
              description={
                current
                  ? `Version ${current.number}, published ${formatDate(current.publishedAt)}${current.publishedBy ? ` by ${current.publishedBy}` : ""}.`
                  : "Nothing has been published, so no client is asked to accept anything."
              }
            />
            {current ? (
              <AdminPanel>
                <AgreementText body={current.body} />
              </AdminPanel>
            ) : null}
            {earlier.length > 0 ? (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary">
                  Earlier versions ({earlier.length})
                </summary>
                <ul className="space-y-3 pt-2">
                  {earlier.map((wording) => (
                    <li key={wording.id}>
                      <AdminPanel className="space-y-3">
                        <p className="text-sm font-semibold">
                          Version {wording.number}, published {formatDate(wording.publishedAt)}
                        </p>
                        <AgreementText body={wording.body} />
                      </AdminPanel>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>

          {canPublish && !error ? (
            <PublishWording
              // Starts again from whatever is current once something is published.
              key={current?.id ?? "first"}
              data={data}
              onPublished={async (message) => {
                setPublished(message);
                window.scrollTo({ top: 0 });
                invalidateAdminResource(CACHE_KEY);
                await refetch();
              }}
            />
          ) : null}

          <section className="space-y-3" aria-labelledby="agreement-clients">
            <AdminSectionHeader title="Clients" titleId="agreement-clients" />
            <AdminPanel padding={false}>
              {data.clients.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">There are no clients yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.clients.map(({ latest, name, organizationId, status }) => (
                    <li
                      key={organizationId}
                      className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-foreground">{name}</p>
                        <p className="break-words text-sm text-muted-foreground">
                          {latest
                            ? `Version ${latest.wordingNumber} accepted by ${acceptedBy(latest)}`
                            : "Has never accepted an agreement"}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={`w-fit shrink-0 rounded-md ${portalToneBadge(STATUS[status].tone)}`}
                      >
                        {STATUS[status].label}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </AdminPanel>
          </section>
        </>
      )}
    </div>
  );
}

function PublishWording({
  data: { clients, wordings },
  onPublished,
}: {
  data: AdminAgreement;
  onPublished: (message: string) => Promise<void>;
}) {
  const [current] = wordings;
  const [text, setText] = useState(current?.body ?? "");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = text.trim() !== "" && text.trim() !== current?.body;
  const never = clients.filter(({ latest }) => !latest).length;
  const before = clients.length - never;

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text, replaces: current?.number ?? 0 }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error);
      await onPublished(
        `Version ${body.data.number} is published. ${clientCount(body.data.clientsAsked)} ${body.data.clientsAsked === 1 ? "has" : "have"} been asked to accept it.`,
      );
    } catch (problem) {
      setError(
        (problem instanceof Error && problem.message) || "The agreement could not be published.",
      );
    } finally {
      setConfirming(false);
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3" aria-labelledby="new-wording">
      <AdminSectionHeader
        title={current ? "Publish new wording" : "Publish the first wording"}
        titleId="new-wording"
        description="Plain text. Clients see it exactly as it is here, with the same line breaks."
      />
      <AdminPanel className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="agreement-body">The agreement</Label>
          <Textarea
            id="agreement-body"
            className="min-h-72 leading-7"
            maxLength={100_000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        {error ? <AdminAlert>{error}</AdminAlert> : null}
        <Button
          type="button"
          className="h-11"
          disabled={!changed || busy}
          onClick={() => setConfirming(true)}
        >
          Publish…
        </Button>
      </AdminPanel>

      <AlertDialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish this to every client?</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              It can&apos;t be edited or taken back afterwards, only replaced with new wording.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-foreground">
            {never > 0 ? (
              <li>
                <strong className="font-semibold">
                  {clientCount(never)} will be locked out until they accept.
                </strong>{" "}
                They have never accepted an agreement. Their hiring managers can&apos;t work until
                they do.
              </li>
            ) : null}
            {before > 0 ? (
              <li>
                {clientCount(before)} will be asked to accept the new wording, and can carry on
                working.
              </li>
            ) : null}
            <li>Everyone who looks after a client&apos;s agreement gets an email.</li>
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
            <Button type="button" disabled={busy} onClick={() => void publish()}>
              {busy ? "Publishing…" : "Publish to every client"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
