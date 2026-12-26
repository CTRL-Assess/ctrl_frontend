"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  Loader2,
  RefreshCw,
  RotateCw,
  Send,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AdminAlert,
  AdminPageHeader,
  AdminPanel,
  AdminSectionHeader,
  AdminStatTile,
} from "@/components/admin/admin-portal-ui";
import {
  PortalEmptyState,
  portalBadgeClass,
  portalInputClass,
} from "@/components/dashboard/portal/portal-ui";
import {
  portalIconWrapLgClass,
  portalLabelClass,
  portalToneBadge,
} from "@/components/dashboard/portal/portal-design-tokens";
import { CLIENT_PLATFORM_FEATURES } from "@/lib/client/entitlements";
import {
  formatMoney,
  formatPoundsInput,
  parsePoundsInput,
} from "@/lib/money";
import {
  fetchPortalJson,
  invalidatePortalCache,
} from "@/lib/portal-fetch-cache";
import { cn } from "@/lib/utils";
import { ContractTier, ContractTierPricing } from "@/types";

type PricingForm = {
  currency: string;
  basePlatformYearlyPence: number;
  seatMonthlyPence: number;
  assessmentAddonPence: number;
  featurePrices: Record<string, number>;
  founderOfferExpiresAt: string | null;
  defaultFounderDiscountPercent: number;
  contractTypePrices: Record<ContractTier, ContractTierPricing>;
};



const CONTRACT_TIER_ORDER: ContractTier[] = [
  "essential",
  "professional",
  "founder",
];

const DEFAULT_CONTRACT_TYPE_PRICES: Record<ContractTier, ContractTierPricing> = {
  essential: {
    label: "Essential",
    basePlatformYearlyPence: 0,
    includedSeatCount: 1,
    deliveryRemoteIncluded: false,
    deliveryHybridIncluded: false,
  },
  professional: {
    label: "Professional",
    basePlatformYearlyPence: 0,
    includedSeatCount: 3,
    deliveryRemoteIncluded: true,
    deliveryHybridIncluded: true,
  },
  founder: {
    label: "Founder",
    basePlatformYearlyPence: 0,
    includedSeatCount: 3,
    deliveryRemoteIncluded: true,
    deliveryHybridIncluded: true,
  },
};

type ExpiringContract = {
  contractDocumentId: string;
  clientDocumentId: string | null;
  clientName: string;
  seatCount: number;
  startDate: string;
  endDate: string;
  daysUntilExpiry: number | null;
  paymentStatus: string;
  pendingRenewal: {
    billingRequestDocumentId: string;
    billingStatus: string;
    amountDuePence: number | null;
    currency: string;
  } | null;
};

function expiryDetailClass(days: number | null) {
  if (days === null) return "text-muted-foreground";
  if (days <= 30) return "font-medium text-foreground";
  return "text-muted-foreground";
}

function normalizeContractTypePrices(raw: unknown): Record<ContractTier, ContractTierPricing> {
  const source = raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Partial<Record<ContractTier, Partial<ContractTierPricing>>>)
    : {};

  return CONTRACT_TIER_ORDER.reduce((acc, tier) => {
    const defaults = DEFAULT_CONTRACT_TYPE_PRICES[tier];
    const value = source[tier] ?? {};
    acc[tier] = {
      label: String(value.label ?? defaults.label),
      basePlatformYearlyPence:
        Number(value.basePlatformYearlyPence ?? defaults.basePlatformYearlyPence) || 0,
      includedSeatCount: Number(value.includedSeatCount ?? defaults.includedSeatCount) || 0,
      deliveryRemoteIncluded:
        typeof value.deliveryRemoteIncluded === "boolean"
          ? value.deliveryRemoteIncluded
          : defaults.deliveryRemoteIncluded,
      deliveryHybridIncluded:
        typeof value.deliveryHybridIncluded === "boolean"
          ? value.deliveryHybridIncluded
          : defaults.deliveryHybridIncluded,
    };
    return acc;
  }, {} as Record<ContractTier, ContractTierPricing>);
}

export function AdminBillingContent() {
  const [pricing, setPricing] = useState<PricingForm>({
    currency: "gbp",
    basePlatformYearlyPence: 0,
    seatMonthlyPence: 0,
    assessmentAddonPence: 0,
    featurePrices: {},
    founderOfferExpiresAt: null,
    defaultFounderDiscountPercent: 33,
    contractTypePrices: DEFAULT_CONTRACT_TYPE_PRICES,
  });
  const [expiring, setExpiring] = useState<ExpiringContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [resendingRenewalId, setResendingRenewalId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = async (force = false) => {
    if (!force) setLoading(true);
    setError(null);
    try {
      const [pricing, expiringContracts] = await Promise.all([
        fetchPortalJson({
          key: "admin:billing:pricing",
          url: "/api/admin/billing/pricing",
          fallback: {
            currency: "gbp",
            basePlatformYearlyPence: 0,
            seatMonthlyPence: 0,
            assessmentAddonPence: 0,
            featurePrices: {},
            founderOfferExpiresAt: null,
            defaultFounderDiscountPercent: 33,
            contractTypePrices: DEFAULT_CONTRACT_TYPE_PRICES,
          },
          force,
          allowEmpty: true,
          transform: (body) => {
            const data = (body as { data?: Record<string, unknown> }).data ?? {};
            const contractTypePrices = normalizeContractTypePrices(data.contractTypePrices);
            return {
              currency: String(data.currency ?? "gbp"),
              basePlatformYearlyPence: Number(
                data.basePlatformYearlyPence ?? data.basePlatformMonthlyPence ?? 0
              ),
              seatMonthlyPence: Number(data.seatMonthlyPence ?? 0),
              assessmentAddonPence: Number(data.assessmentAddonPence ?? 0),
              featurePrices: (data.featurePrices as Record<string, number>) ?? {},
              founderOfferExpiresAt: data.founderOfferExpiresAt ? String(data.founderOfferExpiresAt) : null,
              defaultFounderDiscountPercent: Number(data.defaultFounderDiscountPercent ?? 33) || 33,
              contractTypePrices,
            };
          },
        }),
        fetchPortalJson<ExpiringContract[]>({
          key: "admin:billing:expiring-contracts",
          url: "/api/admin/billing/expiring-contracts?withinDays=90",
          fallback: [],
          force,
          allowEmpty: true,
        }),
      ]);

      setPricing({
        currency: pricing.currency,
        basePlatformYearlyPence: pricing.basePlatformYearlyPence,
        seatMonthlyPence: pricing.seatMonthlyPence,
        assessmentAddonPence: pricing.assessmentAddonPence,
        featurePrices: pricing.featurePrices,
        founderOfferExpiresAt: pricing.founderOfferExpiresAt,
        defaultFounderDiscountPercent: pricing.defaultFounderDiscountPercent,
        contractTypePrices: pricing.contractTypePrices,
      });
      setExpiring(expiringContracts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't load the billing details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateContractPrice = (
    tier: ContractTier,
    key: keyof ContractTierPricing,
    value: string | number | boolean
  ) => {
    setPricing((current) => ({
      ...current,
      contractTypePrices: {
        ...current.contractTypePrices,
        [tier]: {
          ...current.contractTypePrices[tier],
          [key]: value,
        },
      },
    }));
  };

  const sendRenewal = async (clientDocumentId: string) => {
    setRenewingId(clientDocumentId);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/billing/send-renewal/${encodeURIComponent(clientDocumentId)}`,
        { method: "POST" }
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "We couldn't send the renewal invoice");
      setMessage(
        body.data?.newEndDate
          ? `Renewal invoice sent. The contract runs to ${body.data.newEndDate} once they pay.`
          : "Renewal invoice sent to the client."
      );
      invalidatePortalCache("admin:billing:expiring-contracts");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't send the renewal invoice");
    } finally {
      setRenewingId(null);
    }
  };

  const resendRenewalLink = async (billingRequestDocumentId: string) => {
    setResendingRenewalId(billingRequestDocumentId);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/billing/resend-invoice/${encodeURIComponent(billingRequestDocumentId)}`,
        { method: "POST" }
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "We couldn't resend the renewal payment link");
      setMessage("New renewal payment link created. The client can use Pay now again.");
      invalidatePortalCache("admin:billing:expiring-contracts");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't resend the renewal payment link");
    } finally {
      setResendingRenewalId(null);
    }
  };

  const urgentRenewals = useMemo(
    () => expiring.filter((row) => (row.daysUntilExpiry ?? 999) <= 30),
    [expiring]
  );

  return (
    <div className="space-y-8 pb-6">
      <AdminPageHeader
        title="Prices and invoices"
        description="Prices for new contracts, and renewals to invoice. You can't change prices here. Active contracts keep the yearly price they were agreed at."
        notice={
          error ? (
            <AdminAlert>{error}</AdminAlert>
          ) : message ? (
            <AdminAlert tone="info">{message}</AdminAlert>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <AdminStatTile
          label="Professional annual fee"
          value={formatMoney(
            pricing.contractTypePrices.professional.basePlatformYearlyPence,
            pricing.currency
          )}
          detail="The usual price for a year"
          icon={CalendarClock}
        />
        <AdminStatTile
          label="Contracts ending in 90 days"
          value={String(expiring.length)}
          detail={urgentRenewals.length > 0 ? `${urgentRenewals.length} within 30 days` : "None within 30 days"}
          icon={TrendingUp}
        />
      </div>

      <Tabs defaultValue="pricing" className="space-y-6">
        <TabsList className="h-auto flex-wrap gap-1 rounded-xl p-1">
          <TabsTrigger value="pricing" className="rounded-lg px-4">
            Pricing
          </TabsTrigger>
          <TabsTrigger value="renewals" className="rounded-lg px-4">
            Renewals
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pricing" className="space-y-6">
          <AdminPanel className="space-y-6">
            <div className="flex items-start gap-3 border-b border-border/50 pb-4">
              <span className={portalIconWrapLgClass}>
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
              </span>
              <AdminSectionHeader
                className="flex-1 sm:items-start"
                title="Contract prices"
                description="Prices for new contracts, and renewals that aren't locked to an earlier price. Once a client pays, their yearly price is locked: for 3 years on Founder, and until the contract ends on Essential and Professional. Price rises don't affect it before then."
              />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              {CONTRACT_TIER_ORDER.map((tier) => {
                const tierPricing = pricing.contractTypePrices[tier];
                return (
                  <div
                    key={tier}
                    className="space-y-4 rounded-lg border border-border/60 bg-background/45 p-4"
                  >
                    <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
                      <div className="space-y-2">
                        <Label className={portalLabelClass}>Contract name</Label>
                        <Input
                          value={tierPricing.label}
                          onChange={(event) => updateContractPrice(tier, "label", event.target.value)}
                          className={cn(portalInputClass, "h-10")}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className={portalLabelClass}>Included seats</Label>
                        <Input
                          type="number"
                          min={1}
                          value={tierPricing.includedSeatCount}
                          onChange={(event) =>
                            updateContractPrice(
                              tier,
                              "includedSeatCount",
                              Number(event.target.value) || DEFAULT_CONTRACT_TYPE_PRICES[tier].includedSeatCount
                            )
                          }
                          className={cn(portalInputClass, "h-10")}
                        />
                      </div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-1">
                        <PoundField
                          label="Annual contract"
                          pence={tierPricing.basePlatformYearlyPence}
                          onChangePence={(value) =>
                            updateContractPrice(tier, "basePlatformYearlyPence", value)
                          }
                          compact
                        />
                        <p className="text-[11px] text-muted-foreground pl-1">
                          Same as {formatMoney(Math.round(tierPricing.basePlatformYearlyPence / 12), pricing.currency)} a month
                        </p>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={tierPricing.deliveryRemoteIncluded}
                          onChange={(event) =>
                            updateContractPrice(tier, "deliveryRemoteIncluded", event.target.checked)
                          }
                        />
                        Remote included
                      </label>
                      <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={tierPricing.deliveryHybridIncluded}
                          onChange={(event) =>
                            updateContractPrice(tier, "deliveryHybridIncluded", event.target.checked)
                          }
                        />
                        Hybrid included
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-5">
            <AdminSectionHeader
              title="Founder contracts"
              description="When Founder stops showing on the website, and the discount Founder clients get on upgrades."
            />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label className={portalLabelClass}>Offer ends on</Label>
                <Input
                  type="date"
                  value={pricing.founderOfferExpiresAt || ""}
                  onChange={(event) =>
                    setPricing((current) => ({
                      ...current,
                      founderOfferExpiresAt: event.target.value || null,
                    }))
                  }
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
              <div className="space-y-2">
                <Label className={portalLabelClass}>Founder discount (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={pricing.defaultFounderDiscountPercent}
                  onChange={(event) =>
                    setPricing((current) => ({
                      ...current,
                      defaultFounderDiscountPercent: Number(event.target.value) || 0,
                    }))
                  }
                  className={cn(portalInputClass, "h-10")}
                />
              </div>
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-6">
            <div className="flex items-start gap-3 border-b border-border/50 pb-4">
              <span className={portalIconWrapLgClass}>
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <AdminSectionHeader
                className="flex-1 sm:items-start"
                title="Upgrade prices"
                description="What clients pay for extras. Extra seats are added to the monthly bill. Assessments and delivery features are paid for once. Price changes only affect new purchases. The contract itself is for a year, paid monthly."
              />
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <PoundField
                label="Extra hiring manager seat (a month)"
                pence={pricing.seatMonthlyPence}
                onChangePence={(value) =>
                  setPricing((current) => ({ ...current, seatMonthlyPence: value }))
                }
                icon={Users}
              />
              <PoundField
                label="Add-on assessment (one-off)"
                pence={pricing.assessmentAddonPence}
                onChangePence={(value) =>
                  setPricing((current) => ({ ...current, assessmentAddonPence: value }))
                }
              />
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-5">
            <AdminSectionHeader
              title="Optional features"
              description="One-off prices for premium delivery and scoring features."
            />
            <div className="grid gap-4 md:grid-cols-2">
              {CLIENT_PLATFORM_FEATURES.map((feature) => (
                <PoundField
                  key={feature.key}
                  label={feature.label}
                  pence={pricing.featurePrices?.[feature.key] ?? 0}
                  onChangePence={(value) =>
                    setPricing((current) => ({
                      ...current,
                      featurePrices: { ...(current.featurePrices ?? {}), [feature.key]: value },
                    }))
                  }
                  compact
                />
              ))}
            </div>
          </AdminPanel>

          <p className="text-sm text-muted-foreground">
            You can&apos;t change prices on this page. A developer updates them with the SQL price
            seeder.
          </p>
        </TabsContent>

        <TabsContent value="renewals" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Active contracts that end in the next 90 days. Send a renewal invoice to add a year
              from the current end date.
            </p>
            <Button variant="outline" size="sm" className="rounded-xl gap-2" onClick={() => void load(true)}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading contracts…</p>
          ) : expiring.length === 0 ? (
            <PortalEmptyState
              icon={CalendarClock}
              title="No renewals due"
              description="No contracts end in the next 90 days."
            />
          ) : (
            expiring.map((row) => (
              <AdminPanel key={row.contractDocumentId} className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-foreground">{row.clientName}</p>
                      <Badge variant="outline" className={cn(portalBadgeClass, "rounded-full text-[10px]")}>
                        {row.seatCount} seats
                      </Badge>
                      {row.pendingRenewal?.billingStatus === "invoice_sent" ? (
                        <BillingBadge status="invoice_sent" />
                      ) : null}
                      {row.pendingRenewal?.billingStatus === "paid" ? (
                        <BillingBadge status="paid" />
                      ) : null}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Ends{" "}
                      <span className="font-medium text-foreground">
                        {formatDisplayDate(row.endDate)}
                      </span>
                      {row.daysUntilExpiry !== null ? (
                        <span className={cn("ml-2", expiryDetailClass(row.daysUntilExpiry))}>
                          · {row.daysUntilExpiry} day{row.daysUntilExpiry === 1 ? "" : "s"} left
                        </span>
                      ) : null}
                    </p>
                    {row.pendingRenewal?.amountDuePence ? (
                      <p className="text-xs text-muted-foreground">
                        Renewal amount:{" "}
                        {formatMoney(
                          row.pendingRenewal.amountDuePence,
                          row.pendingRenewal.currency ?? "gbp"
                        )}
                      </p>
                    ) : null}
                  </div>
                  {row.pendingRenewal?.billingStatus === "invoice_sent" &&
                  row.pendingRenewal.billingRequestDocumentId ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl gap-2 shrink-0"
                      disabled={
                        resendingRenewalId === row.pendingRenewal.billingRequestDocumentId
                      }
                      onClick={() =>
                        void resendRenewalLink(row.pendingRenewal!.billingRequestDocumentId)
                      }
                    >
                      {resendingRenewalId === row.pendingRenewal.billingRequestDocumentId ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RotateCw className="h-4 w-4" />
                      )}
                      Resend link
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="rounded-xl gap-2 shrink-0"
                      disabled={
                        !row.clientDocumentId ||
                        renewingId === row.clientDocumentId ||
                        row.pendingRenewal?.billingStatus === "paid"
                      }
                      onClick={() =>
                        row.clientDocumentId ? void sendRenewal(row.clientDocumentId) : undefined
                      }
                    >
                      {renewingId === row.clientDocumentId ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Send renewal invoice
                    </Button>
                  )}
              </AdminPanel>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PoundField({
  label,
  pence,
  onChangePence,
  icon: Icon,
  compact,
}: {
  label: string;
  pence: number;
  onChangePence: (pence: number) => void;
  icon?: typeof Users;
  compact?: boolean;
}) {
  const [display, setDisplay] = useState(formatPoundsInput(pence));

  useEffect(() => {
    setDisplay(formatPoundsInput(pence));
  }, [pence]);

  return (
    <div className={cn("space-y-2", compact && "space-y-1.5")}>
      <Label className={cn(portalLabelClass, compact && "normal-case tracking-normal text-xs")}>
        {label}
      </Label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
          £
        </span>
        {Icon ? (
          <Icon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
        ) : null}
        <Input
          inputMode="decimal"
          value={display}
          onChange={(event) => setDisplay(event.target.value)}
          onBlur={() => onChangePence(parsePoundsInput(display))}
          className={cn(portalInputClass, "rounded-xl pl-8", Icon && "pr-10", compact && "h-9 text-sm")}
        />
      </div>
      {!compact && pence > 0 ? (
        <p className="text-xs text-muted-foreground">Saved as {formatMoney(pence)}</p>
      ) : null}
    </div>
  );
}

function BillingBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn(portalToneBadge(status), "rounded-full capitalize")}>
      {status.replace(/_/g, " ")}
    </Badge>
  );
}

function formatDisplayDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
