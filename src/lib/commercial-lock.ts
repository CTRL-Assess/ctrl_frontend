const AGREEMENT_LOCK =
  "This organisation's CTRL account isn't open yet. Someone there needs to accept its agreement with CTRL.";
const CONTRACT_LOCK =
  "This organisation's CTRL account is locked. Someone there needs to check its billing, or ask CTRL.";

const LOCKED =
  /not operational|no_active_contract|contract_not_paid|billing_past_due|billing_unpaid|organization_suspended|contract_outside_term/i;

/** True when the organisation is locked until it pays or accepts its agreement. Not a hard failure. */
export function isCommercialLockMessage(message: string | null | undefined): boolean {
  if (!message) return false;
  return message === AGREEMENT_LOCK || message === CONTRACT_LOCK || LOCKED.test(message);
}

/** The backend names the reason in code, such as "not operational (contract_not_paid)". */
export function readableLockMessage(message: string): string {
  if (!LOCKED.test(message)) return message;
  return message.includes("agreement_not_accepted") ? AGREEMENT_LOCK : CONTRACT_LOCK;
}
