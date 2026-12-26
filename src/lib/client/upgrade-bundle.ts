import {
  CLIENT_DELIVERY_FEATURES,
  type ClientDeliveryFeatureKey,
  type ClientUpgradeBundleItem,
  type ClientUpgradeBundleLineItem,
} from "@/lib/client/entitlements";
export type { ClientUpgradeBundleItem, ClientUpgradeBundleLineItem };

export type ClientUpgradePricing = {
  currency?: string;
  /** Each seat added after activation, billed monthly on the contract subscription. */
  seatMonthlyPence?: number;
  assessmentAddonPence?: number;
  featurePrices?: Record<string, number>;
};

export type QueuedAddonAssessment = {
  slug: string;
  label: string;
};

export type ClientUpgradeDraft = {
  requestedSeats: number;
  deliveryFeatures: Record<ClientDeliveryFeatureKey, boolean>;
  queuedAddonAssessments: QueuedAddonAssessment[];
};

export type ClientEntitlementAssessment = {
  slug: string;
  title: string;
  maxVersion: string;
  summary?: string | null;
  availableVersions?: Array<{ version: string; title: string; description: string | null }>;
};

export function createEmptyUpgradeDraft(currentSeats: number): ClientUpgradeDraft {
  const baseline = Math.max(currentSeats, 1);
  return {
    requestedSeats: baseline,
    deliveryFeatures: {
      deliveryRemote: false,
      deliveryHybrid: false,
    },
    queuedAddonAssessments: [],
  };
}

function seatMonthlyPrice(pricing: ClientUpgradePricing) {
  return pricing.seatMonthlyPence ?? 0;
}

export function computePendingChanges(input: {
  draft: ClientUpgradeDraft;
  currentSeats: number;
  activeDeliveryFeatures: Record<ClientDeliveryFeatureKey, boolean>;
  assessments?: ClientEntitlementAssessment[];
}) {
  const changes: string[] = [];

  if (input.draft.requestedSeats > input.currentSeats) {
    changes.push(`Hiring manager seats: ${input.currentSeats} → ${input.draft.requestedSeats}`);
  }

  for (const feature of CLIENT_DELIVERY_FEATURES) {
    const before = input.activeDeliveryFeatures[feature.key] === true;
    const after = before || input.draft.deliveryFeatures[feature.key] === true;
    if (!before && after) {
      changes.push(`Enable ${feature.label}`);
    }
  }

  for (const assessment of input.draft.queuedAddonAssessments) {
    changes.push(`Add assessment: ${assessment.label}`);
  }

  return changes;
}

export function buildUpgradeBundleItems(input: {
  draft: ClientUpgradeDraft;
  currentSeats: number;
  activeDeliveryFeatures: Record<ClientDeliveryFeatureKey, boolean>;
  assessments?: ClientEntitlementAssessment[];
}): ClientUpgradeBundleItem[] {
  const items: ClientUpgradeBundleItem[] = [];

  if (input.draft.requestedSeats > input.currentSeats) {
    items.push({
      type: "seat_increase",
      currentSeats: input.currentSeats,
      requestedSeats: input.draft.requestedSeats,
    });
  }

  for (const feature of CLIENT_DELIVERY_FEATURES) {
    const alreadyActive = input.activeDeliveryFeatures[feature.key] === true;
    if (!alreadyActive && input.draft.deliveryFeatures[feature.key]) {
      items.push({
        type: "delivery_feature",
        featureKey: feature.key,
      });
    }
  }

  for (const assessment of input.draft.queuedAddonAssessments) {
    items.push({
      type: "new_assessment",
      assessmentSlug: assessment.slug,
      assessmentLabel: assessment.label,
    });
  }

  return items;
}

export function computeLineItems(
  items: ClientUpgradeBundleItem[],
  pricing: ClientUpgradePricing,
  discountPercent?: number
): ClientUpgradeBundleLineItem[] {
  const lineItems: ClientUpgradeBundleLineItem[] = [];

  for (const item of items) {
    switch (item.type) {
      case "seat_increase": {
        const additional = Math.max(0, item.requestedSeats - item.currentSeats);
        if (additional > 0) {
          let unitAmountPence = seatMonthlyPrice(pricing);
          if (discountPercent) {
            unitAmountPence = Math.round(unitAmountPence * (1 - discountPercent / 100));
          }
          lineItems.push({
            label: `${additional} extra hiring manager seat${additional === 1 ? "" : "s"}`,
            quantity: additional,
            unitAmountPence,
            billingInterval: "month",
            ctrlLineKind: "hm_seats",
          });
        }
        break;
      }
      case "delivery_feature": {
        let unitAmountPence = pricing.featurePrices?.[item.featureKey] ?? 0;
        if (discountPercent) {
          unitAmountPence = Math.round(unitAmountPence * (1 - discountPercent / 100));
        }
        lineItems.push({
          label:
            CLIENT_DELIVERY_FEATURES.find((feature) => feature.key === item.featureKey)?.label ??
            item.featureKey,
          quantity: 1,
          unitAmountPence,
          billingInterval: "once",
          ctrlLineKind: "delivery_feature",
        });
        break;
      }
      case "new_assessment": {
        let unitAmountPence = pricing.assessmentAddonPence ?? 0;
        if (discountPercent) {
          unitAmountPence = Math.round(unitAmountPence * (1 - discountPercent / 100));
        }
        lineItems.push({
          label: `Extra assessment: ${item.assessmentLabel}`,
          quantity: 1,
          unitAmountPence,
          billingInterval: "once",
          ctrlLineKind: "assessment_addon",
          assessmentSlug: item.assessmentSlug,
        });
        break;
      }
      default:
        break;
    }
  }

  return lineItems;
}

export function sumLineItems(lineItems: ClientUpgradeBundleLineItem[]) {
  return lineItems.reduce((total, item) => total + item.quantity * item.unitAmountPence, 0);
}
