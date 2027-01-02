import type { CandidateCounts } from "@/lib/activity-sentences";
import type { AgreementReason } from "@/lib/agreement";
import type { ClientArea } from "@/lib/client/areas";
import type { HiringStepRecord } from "@/lib/hiring-steps";

export type ClientContract = {
  documentId?: string;
  seatCount?: number;
  startDate?: string;
  endDate?: string;
  status?: string;
  tier?: string;
  minimumContractedSeats?: number;
  notes?: string | null;
};

export type ClientDashboardSummary = {
  client?: {
    documentId?: string;
    name?: string;
    features?: Record<string, unknown> | null;
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
  };
  /** Null without Team access. */
  seats: {
    limit: number;
    used: number;
    available: number;
  } | null;
  /** Final candidates nobody has picked up. Null without Final candidates. */
  candidatesToPickUp: number | null;
  activeContract?: ClientContract | null;
};

/** Someone a hiring manager passed on. */
export type ClientSharedCandidate = {
  documentId: string;
  candidateName: string;
  candidateEmail: string;
  campaignName: string;
  role: string;
  /** Oldest first. The last one is where they are now, and there's always one. */
  steps: HiringStepRecord[];
};

export type ClientOutreachTemplateKey = "inperson" | "phone" | "not_proceeding";

export type ClientOutreachTemplatePrefill = {
  subject: string;
  body: string;
};

export type ClientOutreachTemplates = Record<
  ClientOutreachTemplateKey,
  ClientOutreachTemplatePrefill
>;

export type ClientAccessCode = {
  documentId: string;
  code?: string;
  expiresAt: string;
  status: string;
  targetRole: string;
  createdAt?: string;
  updatedAt?: string;
  invitedEmail?: string | null;
  seatNumber?: number | null;
  seatLabel?: string | null;
};

export type ClientHiringManagerSeat = {
  documentId: string;
  name: string;
  email: string;
  status: "active" | "previous";
  createdAt?: string;
  seatId?: string | null;
  seatNumber?: number | null;
  seatLabel?: string | null;
  accessCodeDocumentId?: string | null;
  /** For someone who has left: the ones still waiting for a new owner. */
  openCampaigns: number;
};

/** Who is signed in to the client portal, and what they can open. */
export type ClientAccess = {
  membershipId: string;
  isOwner: boolean;
  areas: ClientArea[];
};

/** Someone at the client, or someone invited who hasn't joined yet. */
export type ClientPerson = {
  /** Of the invitation, for someone who hasn't joined yet. */
  id: string;
  name: string;
  email: string;
  invited: boolean;
  /** Their invitation ran out before they used it. */
  expired: boolean;
};

export type ClientPortalUser = ClientPerson & {
  isOwner: boolean;
  /** The only one who can change the other owners, called sub-owners. */
  isMainOwner: boolean;
  areas: ClientArea[];
};

export type ClientOverviewData = {
  summary: ClientDashboardSummary | null;
  accessCodes: ClientAccessCode[];
  hiringManagers: ClientHiringManagerSeat[];
  portalUsers: ClientPortalUser[];
  /** Who interviews candidates. Hiring managers put them on campaigns. */
  assessors: ClientPerson[];
  /** CTRL has switched interviews on for this client, so it can have assessors. */
  canHaveAssessors: boolean;
};

export type ClientAuditLog = {
  id: string;
  actorUserId: string;
  actorRole: string;
  actionType: string;
  resource: string;
  resourceId?: string | null;
  campaignId?: string | null;
  candidates?: CandidateCounts;
  metadata?: Record<string, unknown> | null;
  occurredAt: string;
  createdAt: string;
  actorDisplayName?: string;
  clientDisplayName?: string | null;
  resourceDisplayName?: string | null;
  metadataResolved?: Record<string, string>;
  summary?: string;
};

export type BackendClientEntitlements = {
  client: {
    documentId?: string;
    name?: string;
    billingStatus?: string;
    autoRenew?: boolean;
  };
  contractActive: boolean;
  contract: {
    documentId?: string;
    seatCount?: number;
    startDate?: string;
    endDate?: string;
    status?: string;
    paymentStatus?: string;
    paidAt?: string | null;
    daysUntilExpiry?: number | null;
    tier?: string;
    minimumContractedSeats?: number;
    founderDiscountPercent?: number | null;
  } | null;
  platformFeatures: Record<string, boolean>;
  deliveryFeatures?: Record<string, boolean>;
  defaultAssessments: Array<{
    slug: string;
    title: string;
    maxVersion: string;
    includedByDefault: boolean;
    entitlementTier?: "core" | "premium" | string;
    availableVersions?: Array<{ version: string; title: string; description: string | null }>;
  }>;
  additionalAssessments: Array<{
    slug: string;
    title: string;
    summary?: string | null;
    maxVersion: string;
    entitlementTier?: "core" | "premium" | string;
    availableVersions?: Array<{ version: string; title: string; description: string | null }>;
  }>;
  requestableAssessments: Array<{
    slug: string;
    title: string;
    summary?: string | null;
    entitlementTier?: "core" | "premium" | string;
  }>;
  canRequestUpgrades: boolean;
  /** Whether the agreement with CTRL is waiting to be accepted, and why. */
  agreementNeeded: AgreementReason | null;
  lockState?: {
    operational: boolean;
    reason: string | null;
    userMessage: string;
  };
};
