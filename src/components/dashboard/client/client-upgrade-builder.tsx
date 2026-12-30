"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { AssessmentMark, BriefCard, BriefCardTitle } from "@/components/dashboard/brief/brief-ui";
import { LeavePageCheck } from "@/components/dashboard/client/portal/leave-check";
import { Problem } from "@/components/dashboard/client/client-invite-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CLIENT_DELIVERY_FEATURES,
  type ClientDeliveryFeatureKey,
  type ClientUpgradeRequestPayload,
} from "@/lib/client/entitlements";
import {
  buildUpgradeBundleItems,
  computeLineItems,
  computePendingChanges,
  createEmptyUpgradeDraft,
  sumLineItems,
  type ClientUpgradeDraft,
  type ClientUpgradePricing,
} from "@/lib/client/upgrade-bundle";
import { BILLING_CYCLE_PRO_RATA_HINT } from "@/lib/stripe/subscription-checkout";
import { formatMoney } from "@/lib/money";
import type { ClientEntitlements } from "@/hooks/use-client-portal";

function getActiveDeliveryFeatures(entitlements: ClientEntitlements | null) {
  const fromDelivery = entitlements?.deliveryFeatures ?? {};
  const fromPlatform = entitlements?.platformFeatures ?? {};
  return {
    deliveryRemote: fromDelivery.deliveryRemote === true || fromPlatform.deliveryRemote === true,
    deliveryHybrid: fromDelivery.deliveryHybrid === true || fromPlatform.deliveryHybrid === true,
  } satisfies Record<ClientDeliveryFeatureKey, boolean>;
}

export function ClientUpgradeBuilder({
  entitlements,
  canRequestUpgrades,
  submitting,
  onSubmit,
}: {
  entitlements: ClientEntitlements | null;
  canRequestUpgrades: boolean;
  submitting: boolean;
  onSubmit: (payload: ClientUpgradeRequestPayload) => Promise<void>;
}) {
  const currentSeats = entitlements?.contract?.seatCount ?? 0;
  const activeDeliveryFeatures = getActiveDeliveryFeatures(entitlements);
  const requestableDeliveryFeatures = useMemo(
    () => CLIENT_DELIVERY_FEATURES.filter((feature) => !activeDeliveryFeatures[feature.key]),
    [activeDeliveryFeatures]
  );
  const showDeliverySection = requestableDeliveryFeatures.length > 0;
  const activatedAssessments = useMemo(() => {
    const core = (entitlements?.defaultAssessments ?? []).map(({ slug, title }) => ({ slug, title }));
    const premium = (entitlements?.additionalAssessments ?? []).map(({ slug, title }) => ({ slug, title }));
    return [...core, ...premium];
  }, [entitlements?.additionalAssessments, entitlements?.defaultAssessments]);
  const requestableAssessments = entitlements?.requestableAssessments ?? [];

  const [draft, setDraft] = useState<ClientUpgradeDraft>(() => createEmptyUpgradeDraft(currentSeats));
  const [pricing, setPricing] = useState<ClientUpgradePricing | null>(null);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [fieldError, setFieldError] = useState<string | null>(null);
  /** What they're typing, which can be too low or empty until they've finished. */
  const [typedSeats, setTypedSeats] = useState<string | null>(null);

  useEffect(() => {
    setDraft(createEmptyUpgradeDraft(currentSeats));
  }, [currentSeats, entitlements?.client?.documentId]);

  useEffect(() => {
    let cancelled = false;
    const loadPricing = async () => {
      setPricingLoading(true);
      try {
        const response = await fetch("/api/client/billing/pricing", { cache: "no-store" });
        const body = await response.json().catch(() => ({}));
        if (!cancelled && response.ok) {
          setPricing((body.data ?? null) as ClientUpgradePricing | null);
        }
      } catch {
        if (!cancelled) setPricing(null);
      } finally {
        if (!cancelled) setPricingLoading(false);
      }
    };
    void loadPricing();
    return () => {
      cancelled = true;
    };
  }, []);

  const pendingChanges = useMemo(
    () =>
      computePendingChanges({
        draft,
        currentSeats,
        activeDeliveryFeatures,
      }),
    [draft, currentSeats, activeDeliveryFeatures]
  );

  const bundleItems = useMemo(
    () =>
      buildUpgradeBundleItems({
        draft,
        currentSeats,
        activeDeliveryFeatures,
      }),
    [draft, currentSeats, activeDeliveryFeatures]
  );

  const discountPercent = entitlements?.contract?.founderDiscountPercent ?? undefined;

  const lineItems = useMemo(
    () => (pricing ? computeLineItems(bundleItems, pricing, discountPercent) : []),
    [bundleItems, pricing, discountPercent]
  );

  const monthlyRecurringTotal = useMemo(
    () =>
      sumLineItems(lineItems.filter((item) => item.billingInterval === "month")),
    [lineItems]
  );
  const oneTimeTotal = useMemo(
    () =>
      sumLineItems(lineItems.filter((item) => item.billingInterval !== "month")),
    [lineItems]
  );

  const updateDraft = (patch: Partial<ClientUpgradeDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  const toggleDeliveryFeature = (featureKey: ClientDeliveryFeatureKey) => {
    if (activeDeliveryFeatures[featureKey]) return;
    setDraft((current) => ({
      ...current,
      deliveryFeatures: {
        ...current.deliveryFeatures,
        [featureKey]: !current.deliveryFeatures[featureKey],
      },
    }));
  };

  const toggleQueuedAssessment = (slug: string, label: string) => {
    setDraft((current) => {
      const alreadyQueued = current.queuedAddonAssessments.some(
        (assessment) => assessment.slug === slug
      );
      if (alreadyQueued) {
        return {
          ...current,
          queuedAddonAssessments: current.queuedAddonAssessments.filter(
            (assessment) => assessment.slug !== slug
          ),
        };
      }
      return {
        ...current,
        queuedAddonAssessments: [
          ...current.queuedAddonAssessments,
          { slug, label },
        ],
      };
    });
  };

  const handleSubmit = async () => {
    setFieldError(null);

    if (bundleItems.length === 0) {
      setFieldError("Add at least one change first.");
      return;
    }

    try {
      await onSubmit({
        type: "upgrade_bundle",
        items: buildUpgradeBundleItems({
          draft,
          currentSeats,
          activeDeliveryFeatures,
        }),
        lineItems: lineItems.length > 0 ? lineItems : undefined,
      });
      setDraft(createEmptyUpgradeDraft(currentSeats));
    } catch (error) {
      setFieldError(error instanceof Error ? error.message : "We couldn't send your request");
    }
  };

  const currency = pricing?.currency ?? "gbp";
  const has = (slug: string) => draft.queuedAddonAssessments.some((assessment) => assessment.slug === slug);
  const fewest = Math.max(currentSeats, 1);

  return (
    <fieldset disabled={!canRequestUpgrades || submitting} className="ctrl-split m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">What to add</legend>
      <LeavePageCheck unsaved={pendingChanges.length && !submitting ? { title: "Leave without sending your request?", about: "What you've added will be lost." } : null} />
      {canRequestUpgrades ? null : (
        <p className="mb-5 text-muted-foreground">You can add to your plan once your contract has started. Contact CTRL Support if you need help.</p>
      )}
      <div className="ctrl-split-grid">
        <div className="space-y-8">
          <section aria-labelledby="add-seats">
            <h2 id="add-seats" className="text-[1.0625rem] font-semibold">Hiring manager seats</h2>
            <p className="mt-1 text-[0.9375rem] text-muted-foreground">
              Each extra seat is added to your monthly bill. You can add seats here, but you can&apos;t remove them.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" className="h-11 w-11 p-0" aria-label="One seat fewer" disabled={draft.requestedSeats <= fewest} onClick={() => { setTypedSeats(null); updateDraft({ requestedSeats: Math.max(currentSeats, draft.requestedSeats - 1) }); }}>
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Input
                  type="number"
                  inputMode="numeric"
                  aria-label="Hiring manager seats"
                  min={fewest}
                  value={typedSeats ?? draft.requestedSeats}
                  onChange={(event) => {
                    // Half-typed numbers can be too low, so only the rest counts until they've finished.
                    setTypedSeats(event.target.value);
                    const next = Math.floor(Number(event.target.value));
                    updateDraft({ requestedSeats: Number.isFinite(next) ? Math.max(fewest, next) : fewest });
                  }}
                  onBlur={() => setTypedSeats(null)}
                  className="h-11 w-20 text-center text-[1rem] tabular-nums"
                />
                <Button type="button" variant="outline" className="h-11 w-11 p-0" aria-label="One more seat" onClick={() => { setTypedSeats(null); updateDraft({ requestedSeats: draft.requestedSeats + 1 }); }}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              <p className="text-[0.9375rem] tabular-nums text-muted-foreground" role="status">
                You have {currentSeats}{draft.requestedSeats > currentSeats ? `, adding ${draft.requestedSeats - currentSeats}` : ""}
              </p>
            </div>
          </section>

          {showDeliverySection ? (
            <AddList
              title="How people take assessments"
              items={requestableDeliveryFeatures.map(({ key, label }) => ({ id: key, title: label, about: null, added: draft.deliveryFeatures[key], toggle: () => toggleDeliveryFeature(key) }))}
            />
          ) : null}

          {requestableAssessments.length ? (
            <AddList
              title="Assessments"
              items={requestableAssessments.map(({ slug, summary, title }) => ({ id: slug, title, about: summary, added: has(slug), toggle: () => toggleQueuedAssessment(slug, title) }))}
            />
          ) : null}
          {activatedAssessments.length ? (
            <section aria-labelledby="add-have">
              <h2 id="add-have" className="text-[1.0625rem] font-semibold">Assessments you already have</h2>
              <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-[0.9375rem]">
                {activatedAssessments.map(({ slug, title }) => <li key={slug} className="flex items-center gap-2"><AssessmentMark name={title} />{title}</li>)}
              </ul>
              {requestableAssessments.length ? null : <p className="mt-2 text-[0.9375rem] text-muted-foreground">You already have every premium assessment.</p>}
            </section>
          ) : null}
        </div>

        <aside aria-label="Your request" className="ctrl-split-side">
          <BriefCard boxed>
            <BriefCardTitle>Your request</BriefCardTitle>
            {pendingChanges.length === 0 ? <p className="mt-1.5 text-[0.9375rem] text-muted-foreground">Nothing added yet.</p> : (
              <ul className="mt-2 space-y-2 text-[0.9375rem]">
                {pendingChanges.map((change) => (
                  <li key={change} className="flex items-start gap-2"><Check className="mt-1 h-4 w-4 shrink-0 text-success" aria-hidden="true" /><span className="min-w-0 break-words">{change}</span></li>
                ))}
              </ul>
            )}

            {lineItems.length > 0 ? (
              <div className="mt-4 border-t border-border pt-4">
                <p className="font-semibold">Estimated cost</p>
                {discountPercent ? <p className="text-[0.9375rem] text-success">Includes your founder discount of {discountPercent}%.</p> : null}
                <ul className="mt-2 space-y-1.5 text-[0.9375rem]">
                  {lineItems.map((item) => (
                    <li key={item.label} className="flex items-baseline justify-between gap-4">
                      <span className="min-w-0 break-words text-muted-foreground">{item.label}{item.quantity > 1 && item.ctrlLineKind !== "hm_seats" ? ` × ${item.quantity}` : ""}</span>
                      <span className="shrink-0 tabular-nums">{formatMoney(item.quantity * item.unitAmountPence, currency)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-3 space-y-1.5 border-t border-border pt-3 font-semibold">
                  {monthlyRecurringTotal > 0 ? <Total label="Added to your monthly bill" value={`${formatMoney(monthlyRecurringTotal, currency)} a month`} /> : null}
                  {oneTimeTotal > 0 || monthlyRecurringTotal === 0 ? <Total label="To pay once" value={formatMoney(oneTimeTotal, currency)} /> : null}
                </dl>
                {monthlyRecurringTotal > 0 ? (
                  <p className="mt-3 text-[0.875rem] text-muted-foreground">
                    {BILLING_CYCLE_PRO_RATA_HINT} New seats are added to your contract. You&apos;ll only pay for part of the first month, on your next bill.
                  </p>
                ) : null}
              </div>
            ) : pendingChanges.length === 0 ? null : (
              <p className="mt-3 text-[0.9375rem] text-muted-foreground">
                {pricingLoading ? "Loading prices…" : "CTRL will check your request, and the final price will be on your invoice."}
              </p>
            )}

            <div className="mt-4 space-y-3">
              <Problem text={fieldError} />
              <Button type="button" className="h-11 w-full" disabled={pendingChanges.length === 0} onClick={() => void handleSubmit()}>
                {submitting ? "Sending…" : "Send request"}
              </Button>
              <p className="text-[0.875rem] text-muted-foreground">You won&apos;t be charged for sending it.</p>
            </div>
          </BriefCard>
        </aside>
      </div>
    </fieldset>
  );
}

const Total = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline justify-between gap-4"><dt>{label}</dt><dd className="shrink-0 tabular-nums">{value}</dd></div>
);

function AddList({ title, items }: { title: string; items: readonly { id: string; title: string; about?: string | null; added: boolean; toggle: () => void }[] }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-[1.0625rem] font-semibold">{title}</h2>
      <ul className="mt-1.5 border-t border-border">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-5 border-b border-border py-3.5">
            <div className="min-w-0">
              <p className="break-words font-semibold">{item.title}</p>
              {item.about ? <p className="break-words text-[0.9375rem] text-muted-foreground">{item.about}</p> : null}
            </div>
            <Button type="button" variant={item.added ? "default" : "outline"} aria-pressed={item.added} aria-label={`${item.added ? "Added" : "Add"}, ${item.title}`} className="h-10 min-w-24 shrink-0 gap-1.5" onClick={item.toggle}>
              {item.added ? <Check className="h-4 w-4" aria-hidden="true" /> : null}{item.added ? "Added" : "Add"}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
