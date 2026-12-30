"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, FileText } from "lucide-react";
import { BriefCallout, BriefCard, BriefEmpty, BriefLoading, BriefPill } from "@/components/dashboard/brief/brief-ui";
import { PageHeader } from "@/components/dashboard/brief/page-header";
import {
  acceptedBy,
  AgreementTermsTable,
  AgreementText,
  PrintAgreementButton,
} from "@/components/dashboard/agreement-details";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import { LeavePageCheck } from "@/components/dashboard/client/portal/leave-check";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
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
import { usePortalReload } from "@/hooks/use-portal-refresh";
import { AGREEMENT_REASONS, type ClientAgreement } from "@/lib/agreement";

type NeededAgreement = Extract<ClientAgreement, { status: "needed" }>;

/** Where someone reads and accepts their organisation's agreement with CTRL. */
export function ClientAgreementContent() {
  const { can, entitlements, loadEntitlements, loadOverview } = useClientPortal();
  const [agreement, setAgreement] = useState<ClientAgreement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justAccepted, setJustAccepted] = useState(false);

  const load = useCallback(async (quiet = false) => {
    try {
      const response = await fetch("/api/client/agreement");
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error);
      setAgreement(body.data);
      setError(null);
      return true;
    } catch (problem) {
      if (!quiet) setError((problem instanceof Error && problem.message) || "We couldn't load your agreement.");
      return false;
    }
  }, []);

  usePortalReload((quiet) => load(quiet));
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

  const status = agreement?.status === "accepted" ? <BriefPill tone="live">Accepted</BriefPill>
    : agreement?.status === "needed" ? <BriefPill tone="now">Needs accepting</BriefPill> : undefined;

  return (
    <>
      <PageHeader title="Agreement" status={status} lead="Your organisation's agreement with CTRL." />
      <div className="space-y-8">
        {error ? (
          <PortalAlert><p>{error}</p><Button type="button" variant="outline" className="mt-3 h-10" onClick={() => void load()}>Try again</Button></PortalAlert>
        ) : agreement?.status === "needed" ? <BriefCallout title={AGREEMENT_REASONS[agreement.why]} />
          : justAccepted ? (
            <p role="status" className="flex items-start gap-3 rounded-lg bg-success/10 px-4 py-3">
              <Check className="mt-[calc((1lh-1rem)/2)] h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span>
                Thank you. The agreement has been accepted.
                {unpaid && can("billing") ? (
                  <> Next, <Link className="font-semibold underline underline-offset-4" href="/client-dashboard/billing">pay to open your account</Link>.</>
                ) : unpaid ? " Your account opens once someone with Billing access has paid." : null}
              </span>
            </p>
          ) : null}

        {!agreement ? (error ? null : <BriefLoading label="Loading your agreement…" rows={4} />)
          : agreement.status === "needed" ? <AcceptAgreement agreement={agreement} onAccepted={accepted} onChanged={load} />
          : latest ? null : <BriefEmpty title="Nothing to accept yet">CTRL will put your agreement here when it&apos;s ready, and email you.</BriefEmpty>}

        {agreement && latest ? <AcceptedAgreements agreement={agreement} /> : null}
      </div>
    </>
  );
}

function AcceptAgreement({
  agreement,
  onAccepted,
  onChanged,
}: {
  agreement: NeededAgreement;
  onAccepted: () => Promise<void>;
  onChanged: () => Promise<unknown>;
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
        (problem instanceof Error && problem.message) || "We couldn't accept the agreement.",
      );
      setBusy(false);
    }
  };

  return (
    <>
      <LeavePageCheck unsaved={ticked && !busy ? { title: "Leave without accepting?", about: "You've ticked the box, but the agreement isn't accepted until you press Accept the agreement." } : null} />
      <section aria-labelledby="agreement-terms">
        <h2 id="agreement-terms" className="mb-3 text-[1.0625rem] font-semibold">What it covers</h2>
        <AgreementTermsTable terms={terms} />
      </section>
      <section aria-labelledby="agreement-accept">
        <h2 id="agreement-accept" className="text-[1.0625rem] font-semibold">Accept it</h2>
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">Only accept if you&apos;re allowed to do so for your organisation. We record your name and the date.</p>
        <BriefCard boxed className="mt-3">
          <form className="max-w-xl space-y-5" onSubmit={(event) => void accept(event)} noValidate>
            <div>
              <Button type="button" variant="outline" className="h-11 gap-2" onClick={read}>
                <FileText className="h-4 w-4" aria-hidden="true" />
                Read the licensing agreement
              </Button>
              <p id="agreement-tick-help" className="mt-2 text-[0.9375rem] text-muted-foreground">
                {opened ? "You've opened it, so you can tick the box." : "Open it before you tick the box."}
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Checkbox
                id="agreement-tick"
                className="mt-1"
                checked={ticked}
                disabled={busy || !opened}
                aria-describedby="agreement-tick-help"
                onCheckedChange={(checked) => {
                  setTickedFor(checked === true ? shown : null);
                  setError(null);
                }}
              />
              <Label htmlFor="agreement-tick" className="text-[1rem] font-normal leading-6">I have read and accept the licensing agreement.</Label>
            </div>
            <Problem text={error} />
            <Button type="submit" className="h-11 w-full sm:w-auto" disabled={busy}>{busy ? "Accepting…" : "Accept the agreement"}</Button>
          </form>
        </BriefCard>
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
    <section aria-labelledby="agreement-accepted">
      <h2 id="agreement-accepted" className="text-[1.0625rem] font-semibold">Accepted</h2>
      <ul className="mt-1.5 border-t border-border">
        {agreement.acceptances.map((acceptance, index) => {
          const wording = agreement.wordings.find(({ number }) => number === acceptance.wordingNumber);
          return (
            <li key={acceptance.id} className="space-y-4 border-b border-border py-5">
              <p className="break-words font-semibold">Accepted by {acceptedBy(acceptance)}</p>
              <AgreementTermsTable terms={acceptance.terms} />
              {wording ? (
                <details open={index === 0 && agreement.status === "accepted"}>
                  <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary">What they accepted</summary>
                  <div className="space-y-4 pt-2">
                    <AgreementText body={wording.body} />
                    <PrintAgreementButton wording={wording} />
                  </div>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
