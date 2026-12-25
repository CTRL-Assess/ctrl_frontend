/** Why a client is being asked to accept its agreement with CTRL. */
export type AgreementReason = "first" | "renewal" | "new_wording";

export type AgreementWording = {
  id: string;
  number: number;
  /** Plain text. CTRL publishes it, so it's never kept in this repository. */
  body: string;
  publishedAt: string;
};

export type AgreementTerms = {
  contractId: string;
  term: number;
  tier: string;
  seatCount: number;
  /** Null when CTRL gave them the plan without a charge. */
  annualPricePence: number | null;
  /** Null when the year starts on the day they pay. */
  start: string | null;
  end: string | null;
};

export type AgreementAcceptance = {
  id: string;
  wordingNumber: number;
  acceptedAt: string;
  /** From their account, when they accepted. */
  name: string;
  terms: AgreementTerms;
};

export type ClientAgreement = {
  /** Newest first. */
  acceptances: AgreementAcceptance[];
  /** The wording of each version they accepted. */
  wordings: AgreementWording[];
} & (
  | { status: "not_ready" | "accepted" }
  | {
      status: "needed";
      why: AgreementReason;
      wording: AgreementWording;
      terms: AgreementTerms;
      /** Sent back when accepting, to prove this is what was on the page. */
      shown: string;
    }
);

export type AdminAgreement = {
  wordings: Array<AgreementWording & { publishedBy: string | null }>;
  clients: Array<{
    organizationId: string;
    name: string;
    status: ClientAgreement["status"];
    latest: AgreementAcceptance | null;
  }>;
};

export const AGREEMENT_REASONS: Record<AgreementReason, string> = {
  first: "Accept your organisation's agreement with CTRL to open your account.",
  renewal: "Your next year with CTRL is ready. Accept the agreement before you pay for it.",
  new_wording: "The wording of your organisation's agreement with CTRL has changed.",
};
