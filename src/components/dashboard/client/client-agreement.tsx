"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FileText } from "lucide-react";
import {
  acceptedBy,
  AgreementTermsTable,
  AgreementText,
  PrintAgreementButton,
} from "@/components/dashboard/agreement-details";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { ClientErrorBanner, ClientPageHeader } from "@/components/dashboard/client/client-portal-ui";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import {
  PortalEmptyState,
  PortalInlineLoading,
  PortalPanel,
  PortalSectionHeader,
} from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useClientPortal } from "@/context/client-portal-provider";
import { AGREEMENT_REASONS, type ClientAgreement } from "@/lib/agreement";

type NeededAgreement = Extract<ClientAgreement, { status: "needed" }>;

/** Where someone reads and accepts their organisation's agreement with CTRL. */
export function ClientAgreementContent() {
  const { can, entitlements, loadEntitlements, loadOverview } = useClientPortal();
  const [agreement, setAgreement] = useState<ClientAgreement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justAccepted, setJustAccepted] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/client/agreement");
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error);
      setAgreement(body.data);
      setError(null);
    } catch (problem) {
      setError(
        (problem instanceof Error && problem.message) || "Your agreement could not be loaded.",
      );
    }
  }, []);

  useEffect(() => {
    void load();
    void loadEntitlements();
  }, [load, loadEntitlements]);

  const accepted = async () => {
    setJustAccepted(true);
    window.scrollTo({ top: 0 });
    await Promise.all([load(), loadEntitlements(true), loadOverview(true)]);
  };

  const unpaid = entitlements?.contractActive === false;
  const latest = agreement?.acceptances[0];

  return (
    <div className="space-y-8">
      <ClientPageHeader
        title="Agreement"
        description="Your organisation's agreement with CTRL."
        notice={
          error ? (
            <ClientErrorBanner>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p>{error}</p>
                <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => void load()}>
                  Try again
                </Button>
              </div>
            </ClientErrorBanner>
          ) : agreement?.status === "needed" ? (
            <ClientErrorBanner tone="warning">{AGREEMENT_REASONS[agreement.why]}</ClientErrorBanner>
          ) : justAccepted ? (
            <ClientErrorBanner tone="info">
              Thank you. The agreement has been accepted.
              {unpaid && can("billing") ? (
                <>
                  {" "}
                  Next,{" "}
                  <Link className="underline underline-offset-4" href="/client-dashboard/billing">
                    pay to open your account
                  </Link>
                  .
                </>
              ) : unpaid ? (
                " Your account opens once someone with Billing access has paid."
              ) : null}
            </ClientErrorBanner>
          ) : null
        }
      />

      {!agreement ? (
        error ? null : <PortalInlineLoading message="Loading your agreement…" />
      ) : agreement.status === "needed" ? (
        <AcceptAgreement
          agreement={agreement}
          onAccepted={accepted}
          onChanged={load}
        />
      ) : !latest ? (
        <PortalEmptyState
          icon={FileText}
          title="Nothing to accept yet"
          description="CTRL will put your agreement here when it's ready, and email you."
        />
      ) : null}

      {agreement && latest ? <AcceptedAgreements agreement={agreement} /> : null}
    </div>
  );
}

function AcceptAgreement({
  agreement,
  onAccepted,
  onChanged,
}: {
  agreement: NeededAgreement;
  onAccepted: () => Promise<void>;
  onChanged: () => Promise<void>;
}) {
  const { shown, terms, wording } = agreement;
  // Which terms they opened and ticked, so neither carries over if those change.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const [tickedFor, setTickedFor] = useState<string | null>(null);
  const opened = openedFor === shown;
  const ticked = tickedFor === shown;
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = () => {
    setReading(true);
    setOpenedFor(shown);
    setError(null);
  };

  const accept = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ticked) {
      setError(
        opened ? "Tick the box to accept the agreement." : "Open the agreement, then tick the box.",
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/client/agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accepted: true, shown }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        // The wording or price changed while they were reading.
        if (response.status === 409) void onChanged();
        throw new Error(body.error);
      }
      await onAccepted();
    } catch (problem) {
      setError(
        (problem instanceof Error && problem.message) || "The agreement could not be accepted.",
      );
      setBusy(false);
    }
  };

  return (
    <>
      <section className="space-y-3" aria-labelledby="agreement-terms">
        <PortalSectionHeader title="What it covers" titleId="agreement-terms" />
        <AgreementTermsTable terms={terms} />
      </section>
      <section aria-labelledby="agreement-accept" className="space-y-3">
        <PortalSectionHeader
          title="Accept it"
          titleId="agreement-accept"
          description="Only accept if you're allowed to do so for your organisation. We record your name and the date."
        />
        <PortalPanel>
          <form className="max-w-xl space-y-5" onSubmit={(event) => void accept(event)} noValidate>
            <div>
              <div className="flex items-start gap-3">
                <Checkbox
                  id="agreement-tick"
                  className="mt-1"
                  checked={ticked}
                  disabled={busy || !opened}
                  aria-describedby="agreement-tick-help"
                  onCheckedChange={(checked) => setTickedFor(checked === true ? shown : null)}
                />
                <Label htmlFor="agreement-tick" className="font-normal leading-6">
                  I have read and accept the licensing agreement.
                </Label>
              </div>
              <div className="pl-7">
                <Button
                  type="button"
                  variant="link"
                  className="h-11 gap-2 px-0 underline underline-offset-4"
                  onClick={read}
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Read the licensing agreement
                </Button>
                <p id="agreement-tick-help" className="text-sm text-muted-foreground">
                  {opened ? "You've opened it, so you can tick the box." : "Open it before you tick the box."}
                </p>
              </div>
            </div>
            <Problem text={error} />
            <Button type="submit" className="h-11 w-full sm:w-auto" disabled={busy}>
              {busy ? "Accepting…" : "Accept the agreement"}
            </Button>
          </form>
        </PortalPanel>
      </section>
      <Dialog open={reading} onOpenChange={setReading}>
        <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Licensing agreement</DialogTitle>
            <DialogDescription>
              Version {wording.number}, published on {formatDate(wording.publishedAt)}
            </DialogDescription>
          </DialogHeader>
          <div
            role="region"
            aria-label="Licensing agreement"
            tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto rounded-md border p-4"
          >
            <AgreementText body={wording.body} />
          </div>
          <DialogFooter className="gap-2">
            <PrintAgreementButton wording={wording} />
            <Button type="button" className="h-11" onClick={() => setReading(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AcceptedAgreements({ agreement }: { agreement: ClientAgreement }) {
  return (
    <section className="space-y-3" aria-labelledby="agreement-accepted">
      <PortalSectionHeader title="Accepted" titleId="agreement-accepted" />
      <ul className="space-y-3">
        {agreement.acceptances.map((acceptance, index) => {
          const wording = agreement.wordings.find(
            ({ number }) => number === acceptance.wordingNumber,
          );
          return (
            <li key={acceptance.id}>
              <PortalPanel className="space-y-4">
                <p className="break-words text-sm font-semibold text-foreground">
                  Accepted by {acceptedBy(acceptance)}
                </p>
                <AgreementTermsTable terms={acceptance.terms} />
                <details open={index === 0 && agreement.status === "accepted"}>
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary">
                    What they accepted
                  </summary>
                  {wording ? (
                    <div className="space-y-4 pt-2">
                      <AgreementText body={wording.body} />
                      <PrintAgreementButton wording={wording} />
                    </div>
                  ) : null}
                </details>
              </PortalPanel>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
