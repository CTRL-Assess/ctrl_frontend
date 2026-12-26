"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Send,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  portalBadgeClass,
  portalPanelClass,
} from "@/components/dashboard/portal/portal-design-tokens";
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
import { cn } from "@/lib/utils";

function getActiveDeliveryFeatures(entitlements: ClientEntitlements | null) {
  const fromDelivery = entitlements?.deliveryFeatures ?? {};
  const fromPlatform = entitlements?.platformFeatures ?? {};
  return {
    deliveryRemote: fromDelivery.deliveryRemote === true || fromPlatform.deliveryRemote === true,
    deliveryHybrid: fromDelivery.deliveryHybrid === true || fromPlatform.deliveryHybrid === true,
  } satisfies Record<ClientDeliveryFeatureKey, boolean>;
}

function AssessmentTierBadge({ tier }: { tier: "core" | "premium" }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "shrink-0 rounded-md text-[10px] font-semibold uppercase tracking-wide",
        tier === "premium" ? portalBadgeClass : "text-muted-foreground"
      )}
    >
      {tier === "premium" ? "Premium" : "Core"}
    </Badge>
  );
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
    const core = (entitlements?.defaultAssessments ?? []).map((assessment) => ({
      slug: assessment.slug,
      title: assessment.title,
      tier: "core" as const,
    }));
    const premium = (entitlements?.additionalAssessments ?? []).map((assessment) => ({
      slug: assessment.slug,
      title: assessment.title,
      tier: "premium" as const,
    }));
    return [...core, ...premium];
  }, [entitlements?.additionalAssessments, entitlements?.defaultAssessments]);
  const requestableAssessments = entitlements?.requestableAssessments ?? [];

  const [draft, setDraft] = useState<ClientUpgradeDraft>(() => createEmptyUpgradeDraft(currentSeats));
  const [pricing, setPricing] = useState<ClientUpgradePricing | null>(null);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [assessmentTab, setAssessmentTab] = useState("activated");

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

  const estimatedTotal = useMemo(() => sumLineItems(lineItems), [lineItems]);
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

  return (
    <div className="space-y-6">
      {!canRequestUpgrades ? (
        <p className="rounded-xl border border-border/60 bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
          Contact CTRL Support if you need help setting up your first contract.
        </p>
      ) : null}

      <div className={cn("space-y-5", !canRequestUpgrades && "pointer-events-none opacity-60")}>
        <section className="space-y-3 border-b border-border/60 pb-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Users className="h-4 w-4" aria-hidden="true" />
            Hiring manager seats
          </div>
          <p className="text-sm text-muted-foreground">
            Each extra seat is added to your monthly bill. You can add seats here, but you
            can&apos;t remove them.
          </p>
          <div className="flex max-w-sm items-center gap-3">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-9 w-9 rounded-xl"
              disabled={draft.requestedSeats <= Math.max(currentSeats, 1)}
              onClick={() =>
                updateDraft({ requestedSeats: Math.max(currentSeats, draft.requestedSeats - 1) })
              }
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Input
              type="number"
              min={Math.max(currentSeats, 1)}
              value={draft.requestedSeats}
              onChange={(event) => {
                const next = Number(event.target.value);
                updateDraft({
                  requestedSeats: Number.isFinite(next)
                    ? Math.max(currentSeats, next)
                    : Math.max(currentSeats, 1),
                });
              }}
              className="rounded-xl text-center"
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-9 w-9 rounded-xl"
              onClick={() => updateDraft({ requestedSeats: draft.requestedSeats + 1 })}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            You have {currentSeats} seat{currentSeats === 1 ? "" : "s"}
            {draft.requestedSeats <= currentSeats
              ? " · no seat change"
              : ` · +${draft.requestedSeats - currentSeats} added`}
          </p>
        </section>

        {showDeliverySection ? (
          <section className="space-y-3 border-b border-border/60 pb-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Delivery methods
            </div>
            <ul className="space-y-2">
              {requestableDeliveryFeatures.map((feature) => {
                const queued = draft.deliveryFeatures[feature.key];
                return (
                  <li
                    key={feature.key}
                    className={cn(
                      portalPanelClass,
                      "flex items-center justify-between gap-3 px-3 py-3"
                    )}
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">{feature.label}</p>
                      <p className="text-xs text-muted-foreground">{feature.group}</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={queued ? "default" : "outline"}
                      className="rounded-xl"
                      onClick={() => toggleDeliveryFeature(feature.key)}
                    >
                      {queued ? "Added" : "Add"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section className="space-y-4 border-b border-border/60 pb-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
            Assessments
          </div>

          <Tabs value={assessmentTab} onValueChange={setAssessmentTab}>
            <TabsList className="h-9 w-full justify-start rounded-xl bg-muted/50 p-1 sm:w-auto">
              <TabsTrigger value="activated" className="rounded-lg px-3 text-xs">
                You have ({activatedAssessments.length})
              </TabsTrigger>
              <TabsTrigger value="unactivated" className="rounded-lg px-3 text-xs">
                You can add ({requestableAssessments.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="activated" className="mt-4 space-y-2">
              {activatedAssessments.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground">
                  You don&apos;t have any assessments yet.
                </p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {activatedAssessments.map((assessment) => (
                    <li
                      key={assessment.slug}
                      className={cn(
                        portalPanelClass,
                        "flex items-center justify-between gap-3 px-3 py-3"
                      )}
                    >
                      <p className="text-sm font-semibold text-foreground">
                        {assessment.title}
                      </p>
                      <AssessmentTierBadge tier={assessment.tier} />
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>

            <TabsContent value="unactivated" className="mt-4 space-y-2">
              {requestableAssessments.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground">
                  You already have every premium assessment.
                </p>
              ) : (
                <ul className="space-y-2">
                  {requestableAssessments.map((assessment) => {
                    const queued = draft.queuedAddonAssessments.some(
                      (item) => item.slug === assessment.slug
                    );
                    return (
                      <li
                        key={assessment.slug}
                        className={cn(
                          portalPanelClass,
                          "flex items-center justify-between gap-3 px-3 py-3"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-foreground">
                              {assessment.title}
                            </p>
                            <AssessmentTierBadge tier="premium" />
                          </div>
                          {assessment.summary ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {assessment.summary}
                            </p>
                          ) : null}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={queued ? "default" : "outline"}
                          className="shrink-0 rounded-xl"
                          onClick={() =>
                            toggleQueuedAssessment(assessment.slug, assessment.title)
                          }
                        >
                          {queued ? "Added" : "Add"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Your changes</p>
              <p className="text-xs text-muted-foreground">
                Check these before you send them.
              </p>
            </div>
            <Badge
              variant="outline"
              className={cn("rounded-lg text-[10px] font-semibold", portalBadgeClass)}
            >
              {pendingChanges.length} change{pendingChanges.length === 1 ? "" : "s"}
            </Badge>
          </div>

          {pendingChanges.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground">
              No changes yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {pendingChanges.map((change) => (
                <li
                  key={change}
                  className={cn(
                    portalPanelClass,
                    "flex items-center gap-3 px-3 py-2 text-xs font-medium text-foreground"
                  )}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                  {change}
                </li>
              ))}
            </ul>
          )}

          {lineItems.length > 0 ? (
            <div className="space-y-2 border-t border-border/50 pt-4">
              {discountPercent ? (
                <div className="mb-3 rounded-lg bg-success/10 px-3 py-2 text-xs font-medium text-success">
                  Founder discount: {discountPercent}% off all upgrades.
                </div>
              ) : null}
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Estimated cost
              </p>
              <ul className="space-y-2">
                {lineItems.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-muted-foreground">
                      {item.label} × {item.quantity}
                      {item.billingInterval === "month" ? " / month" : ""}
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatMoney(
                        item.quantity * item.unitAmountPence,
                        pricing?.currency ?? "gbp"
                      )}
                      {item.billingInterval === "month" ? "/mo" : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {monthlyRecurringTotal > 0 && oneTimeTotal > 0 ? (
                <div className="space-y-2 border-t border-border/50 pt-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">
                      Each month, by Direct Debit
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatMoney(monthlyRecurringTotal, pricing?.currency ?? "gbp")}
                      /mo
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">One-off, paid now</span>
                    <span className="font-semibold text-foreground">
                      {formatMoney(oneTimeTotal, pricing?.currency ?? "gbp")}
                    </span>
                  </div>
                </div>
              ) : null}
              {monthlyRecurringTotal > 0 && oneTimeTotal > 0 ? null : (
                <div className="flex items-center justify-between gap-3 border-t border-border/50 pt-3 text-sm font-semibold">
                  <span>{monthlyRecurringTotal > 0 ? "Added to your monthly bill" : "Total"}</span>
                  <span>
                    {formatMoney(estimatedTotal, pricing?.currency ?? "gbp")}
                    {monthlyRecurringTotal > 0 ? "/mo" : ""}
                  </span>
                </div>
              )}
              {monthlyRecurringTotal > 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  {BILLING_CYCLE_PRO_RATA_HINT} New seats are added to your contract. You&apos;ll only pay for part of the first month, on your next bill.
                </p>
              ) : null}
            </div>
          ) : pricingLoading ? (
            <p className="text-xs text-muted-foreground">Loading prices…</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              CTRL will check your request, and the final price will be on your invoice.
            </p>
          )}

          {fieldError ? (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {fieldError}
            </p>
          ) : null}

          <Button
            type="button"
            disabled={!canRequestUpgrades || submitting || pendingChanges.length === 0}
            className="h-11 w-full rounded-xl font-semibold"
            onClick={() => void handleSubmit()}
          >
            {submitting ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 motion-safe:animate-spin"
                  aria-hidden="true"
                />
                Sending…
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" aria-hidden="true" />
                Send request
              </>
            )}
          </Button>
        </section>
      </div>
    </div>
  );
}
