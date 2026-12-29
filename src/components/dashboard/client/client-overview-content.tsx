"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { BriefBar, BriefCallout, BriefCard, BriefCardTitle, BriefFlag, BriefLoading, BriefRowLink } from "@/components/dashboard/brief/brief-ui";
import { headerMainClass, headerQuietClass, PageHeader } from "@/components/dashboard/brief/page-header";
import { ClientAgreementNotice } from "@/components/dashboard/client/client-agreement-notice";
import { ClientPaymentConfirmDialog } from "@/components/dashboard/client/client-payment-confirm-dialog";
import { formatDate } from "@/components/dashboard/client/client-portal-utils";
import { ActivationNotice } from "@/components/dashboard/client/portal/activation-notice";
import { CandidateSwitch } from "@/components/dashboard/client/portal/candidate-switch";
import { PortalAlert } from "@/components/dashboard/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { useClientPortal } from "@/context/client-portal-provider";
import { useClientActivity } from "@/hooks/use-client-activity";
import { isForContract, useClientPayment } from "@/hooks/use-client-payment";
import { useClientWaiting } from "@/hooks/use-client-waiting";
import { ACTIVITY_TIME, activityDay } from "@/lib/client/activity";
import { FINAL_CANDIDATES, personHref, stepHref, timeAtStep, waitingTooLong } from "@/lib/client/final-candidates";
import { isCommercialLockMessage } from "@/lib/commercial-lock";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const TEAM = "/client-dashboard/team";
const BILLING = "/client-dashboard/billing";
/** The rest are a click away on Candidates. */
const PEOPLE_SHOWN = 5;
const ACTIVITY_SHOWN = 5;
/** Long enough to sort out a purchase order. */
const ENDING_SOON_DAYS = 60;

/** What this person needs to do, then a short summary of what they look after. */
export function ClientOverviewContent() {
  const { access, accessError, accessCodes, can, contract, entitlements, error, hiringManagers, loadEntitlements, loadOverview, loadUpgradeRequests, markUpgradeRequestPaid, portalUsers, sharedError, sharedLoaded, summary } = useClientPortal();
  const { agreement, invoices, toPickUp } = useClientWaiting();
  const [seesCandidates, managesTeam, pays, seesActivity] = [can("final_candidates"), can("team"), can("billing"), can("activity_log")];

  // Everyone needs to know if the account is locked, whatever they can open.
  const [plan, setPlan] = useState<"loading" | "loaded" | "failed">(entitlements ? "loaded" : "loading");
  useEffect(() => {
    if (!access) return;
    let current = true;
    void Promise.all([loadEntitlements(false), pays ? loadUpgradeRequests(false) : true]).then((done) => {
      if (current) setPlan(done.includes(false) ? "failed" : "loaded");
    });
    return () => { current = false; };
  }, [access, loadEntitlements, loadUpgradeRequests, pays]);

  const pay = useClientPayment(async (id) => {
    markUpgradeRequestPaid(id);
    await Promise.all([loadEntitlements(true), loadUpgradeRequests(true)]);
    void loadOverview(true);
  });

  const locked = entitlements?.contractActive === false;
  const needsAgreement = entitlements?.agreementNeeded ?? null;
  const activation = invoices.find(({ requestKind }) => requestKind === "contract_activation") ?? null;
  const problem = error ?? accessError ?? (sharedError && !isCommercialLockMessage(sharedError) ? sharedError : null);
  const ready = Boolean(access) && (plan !== "loading" || entitlements) && Boolean(summary || error || locked) && (!seesCandidates || sharedLoaded || sharedError);

  // Nobody has worked here yet, so there's setting up to do.
  const invited = hiringManagers.length > 0 || accessCodes.some(({ invitedEmail }) => invitedEmail);
  const picksUp = portalUsers.some(({ areas }) => areas.includes("final_candidates"));
  const notOpened = locked && (needsAgreement === "first" || activation !== null);
  const isNew = notOpened || (managesTeam && summary !== null && hiringManagers.length === 0);
  const steps: SetupStep[] = [
    ...(can("agreement") ? [{ title: "Accept your agreement with CTRL", done: Boolean(entitlements && !needsAgreement && (!locked || activation)) }] : []),
    ...(pays ? [{ title: "Pay for your first year", done: entitlements?.contractActive === true }] : []),
    ...(managesTeam ? [
      { title: "Invite a hiring manager", about: "They run campaigns and pass people on to you.", done: invited, href: `${TEAM}?invite=hiring-manager`, action: "Invite someone" },
      { title: "Choose who picks up candidates", about: "They check the people your hiring managers pass on, and hire them.", done: picksUp, href: `${TEAM}?invite=recruitment`, action: "Invite someone" },
    ] : []),
  ];
  const settingUp = isNew && steps.some(({ done }) => !done);

  const daysLeft = entitlements?.contract?.daysUntilExpiry ?? null;
  const ending = pays && !locked && entitlements?.contract?.endDate && daysLeft !== null && daysLeft >= 0 && daysLeft <= ENDING_SOON_DAYS ? entitlements.contract.endDate : null;
  const toPay = invoices.filter((invoice) => invoice !== activation);
  const waiting = toPay.length > 0 || ending !== null || toPickUp.length > 0;
  const nobodyPicksUp = managesTeam && !settingUp && !locked && summary !== null && !picksUp;
  const seats = managesTeam ? summary?.seats ?? null : null;
  const summarised = seats !== null || (pays && !locked && Boolean(contract?.endDate));

  const notice = needsAgreement ? <ClientAgreementNotice why={needsAgreement} />
    : activation ? <ActivationNotice invoice={activation} busy={pay.payingId === activation.id} onPay={() => pay.ask(activation)} />
    : locked ? (
      <BriefCallout
        title={`${entitlements?.lockState?.userMessage ?? "Your contract isn't active, or a payment is due."}${pays ? "" : " Someone with Billing access needs to do this."}`}
        action={pays ? <Link className={headerMainClass} href={BILLING}>Pay now</Link> : null}
      />
    ) : null;

  return (
    <>
      <PageHeader title="Overview" />
      <div className="space-y-6">
        {pay.error ? <PortalAlert><p>{pay.error}</p></PortalAlert> : null}
        {problem ? <PortalAlert><p>{problem}</p></PortalAlert> : null}
        {notice}
        {!ready ? (problem ? null : <BriefLoading label="Loading your overview…" rows={5} />) : (
          <>
            {plan === "failed" && !entitlements ? <PortalAlert tone="warning"><p>We couldn&apos;t check your contract and invoices. Try the refresh button.</p></PortalAlert> : null}
            {nobodyPicksUp ? (
              <BriefCallout
                title="Nobody can see final candidates"
                action={<Link className={headerMainClass} href={`${TEAM}?invite=recruitment`}>Give someone access</Link>}
              >
                When a hiring manager passes someone on, nobody will be told and nobody can pick them up.
              </BriefCallout>
            ) : null}

            <div className="ctrl-split">
              <div className={cn(summarised && "ctrl-split-grid")}>
                <div className="space-y-8">
                  {settingUp ? <GettingStarted steps={steps} /> : null}
                  {waiting ? (
                    <section aria-labelledby="overview-waiting">
                      <ListTitle id="overview-waiting" href={toPickUp.length > PEOPLE_SHOWN ? stepHref("passed_on") : undefined} more={`See all ${toPickUp.length} candidates`}>Waiting for you</ListTitle>
                      <ul className="border-t border-border">
                        {toPay.map((invoice) => (
                          <WaitingRow
                            key={invoice.id}
                            title={invoice.subject}
                            about={`${formatMoney(invoice.amountDuePence ?? 0, invoice.currency ?? "gbp")} to pay`}
                            action={needsAgreement && isForContract(invoice)
                              ? <span className="text-[0.9375rem] text-muted-foreground">Accept the agreement first</span>
                              : <Button type="button" className="h-10 px-4" disabled={pay.payingId !== null} onClick={() => pay.ask(invoice)}>{pay.payingId === invoice.id ? "Opening…" : "Pay now"}<span className="sr-only">, {invoice.subject}</span></Button>}
                          />
                        ))}
                        {ending ? (
                          <WaitingRow
                            title={`Your contract ends on ${formatDate(ending)}`}
                            about={entitlements?.client?.autoRenew ? "Auto-renew is on. We'll email you 30 days before it ends." : "Auto-renew is off. Switch it on in Billing to carry on."}
                            action={<Link className={headerQuietClass} href={BILLING}>Open Billing</Link>}
                          />
                        ) : null}
                        {toPickUp.slice(0, PEOPLE_SHOWN).map((candidate) => (
                          <WaitingRow
                            key={candidate.documentId}
                            title={candidate.candidateName}
                            about={candidate.role}
                            when={waitingTooLong(candidate) ? <BriefFlag tone="warn">{timeAtStep(candidate)}</BriefFlag> : timeAtStep(candidate)}
                            action={<Link prefetch={false} className={headerQuietClass} href={personHref(candidate)}>Open<span className="sr-only"> {candidate.candidateName}</span></Link>}
                          />
                        ))}
                      </ul>
                    </section>
                  ) : settingUp || notice || nobodyPicksUp || (plan === "failed" && !entitlements) || problem || agreement ? null : (
                    <BriefCard>
                      <p className="flex items-center gap-2.5 text-[1.0625rem] font-semibold">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-success/15 text-success"><Check className="h-4 w-4" aria-hidden="true" /></span>
                        Nothing&apos;s waiting for you.
                      </p>
                      {seesCandidates ? <p className="mt-2 text-muted-foreground">People appear here when a hiring manager passes them on. <Link className="font-semibold text-primary underline-offset-4 hover:underline" href={FINAL_CANDIDATES}>See all candidates</Link></p> : null}
                    </BriefCard>
                  )}
                  {seesActivity ? <RecentActivity /> : null}
                </div>

                {summarised ? (
                  <aside aria-label="Summary" className="ctrl-split-side space-y-4">
                    {seats ? (
                      <BriefCard boxed aria-labelledby="overview-seats">
                        <BriefCardTitle id="overview-seats">Hiring manager seats</BriefCardTitle>
                        <p className="mt-1 tabular-nums">{seats.used} of {seats.limit} used</p>
                        <BriefBar className="mt-2.5" value={seats.limit ? (seats.used / seats.limit) * 100 : 0} />
                        <BriefRowLink className="-mb-2 mt-2" href={TEAM}>Open Team</BriefRowLink>
                      </BriefCard>
                    ) : null}
                    <CandidateSwitch />
                    {pays && !locked && contract?.endDate ? (
                      <BriefCard boxed aria-labelledby="overview-contract">
                        <BriefCardTitle id="overview-contract">Contract</BriefCardTitle>
                        <p className="mt-1">Ends on {formatDate(contract.endDate)}</p>
                        <p className="text-[0.9375rem] text-muted-foreground">Auto-renew is {entitlements?.client?.autoRenew ? "on" : "off"}</p>
                        <BriefRowLink className="-mb-2 mt-2" href={BILLING}>Open Billing</BriefRowLink>
                      </BriefCard>
                    ) : null}
                  </aside>
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>
      <ClientPaymentConfirmDialog payment={pay.payment} busy={pay.payingId !== null} onCancel={pay.cancel} onConfirm={pay.confirm} />
    </>
  );
}

function ListTitle({ id, href, more, children }: { id: string; href?: string; more?: string; children: ReactNode }) {
  return (
    <div className="mb-1.5 flex min-h-10 items-center justify-between gap-4">
      <h2 id={id} className="text-[1.0625rem] font-semibold">{children}</h2>
      {href ? <BriefRowLink href={href}>{more}</BriefRowLink> : null}
    </div>
  );
}

function WaitingRow({ title, about, when, action }: { title: string; about?: string; when?: ReactNode; action: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-b border-border py-3.5">
      <div className="min-w-0 flex-1 basis-56">
        <p className="break-words font-semibold">{title}</p>
        {about ? <p className="break-words text-[0.9375rem] text-muted-foreground">{about}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.9375rem]">{when}{action}</div>
    </li>
  );
}

type SetupStep = { title: string; about?: string; done: boolean; href?: string; action?: string };

/** What a new client still has to set up. Agreeing and paying have their own button at the top. */
function GettingStarted({ steps }: { steps: readonly SetupStep[] }) {
  const next = steps.findIndex(({ done }) => !done);
  const opened = steps.every(({ done, href }) => done || href);
  return (
    <section aria-labelledby="getting-started">
      <ListTitle id="getting-started">Getting started</ListTitle>
      <ol className="border-t border-border">
        {steps.map(({ title, about, done, href, action }, index) => (
          <li key={title} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-b border-border py-3.5">
            <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
              <span aria-hidden="true" className={cn("mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-semibold tabular-nums", done ? "bg-success/15 text-success" : index === next ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className={cn("break-words font-semibold", done && "font-medium text-muted-foreground")}>{title}{done ? <span className="sr-only">, done</span> : null}</p>
                {about && !done ? <p className="text-[0.9375rem] text-muted-foreground">{about}</p> : null}
              </div>
            </div>
            {href && !done && opened ? <Link className={index === next ? headerMainClass : headerQuietClass} href={href}>{action}</Link> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

function RecentActivity() {
  const { entries, error } = useClientActivity();
  // It's a summary. The page itself says what went wrong.
  if (!entries?.length) return error || entries ? null : <BriefLoading label="Loading activity…" rows={3} />;
  return (
    <section aria-labelledby="overview-activity">
      <ListTitle id="overview-activity" href="/client-dashboard/activity" more="See all">Recent activity</ListTitle>
      <ul className="border-t border-border">
        {entries.slice(0, ACTIVITY_SHOWN).map(({ log, text }) => (
          <li key={log.id} className="flex items-baseline justify-between gap-5 border-b border-border py-3 text-[0.9375rem]">
            <span className="min-w-0 break-words">{text}</span>
            <time className="shrink-0 tabular-nums text-muted-foreground" dateTime={log.occurredAt}>{shortDay(log.occurredAt)}, {ACTIVITY_TIME.format(new Date(log.occurredAt))}</time>
          </li>
        ))}
      </ul>
    </section>
  );
}

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });
const shortDay = (at: string) => {
  const day = activityDay(at);
  return day === "Today" || day === "Yesterday" ? day : DAY_MONTH.format(new Date(at));
};
