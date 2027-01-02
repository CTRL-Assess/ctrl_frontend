/** Roles in the order people are offered them. */
export const ROLE_KINDS = ["staff", "owner", "hiring_manager", "finance_recruitment", "finance", "recruitment", "account_team", "assessor"] as const;
export type RoleKind = (typeof ROLE_KINDS)[number];

/** Says more than the portal does: owners, finance and recruitment all use the Account Panel. */
export function roleKind(membershipRole?: string, clientAreas: readonly string[] = []): RoleKind {
  if (!membershipRole) return "staff";
  if (membershipRole === "client_owner") return "owner";
  if (membershipRole === "hiring_manager" || membershipRole === "assessor") return membershipRole;
  const finance = clientAreas.includes("billing");
  const recruitment = clientAreas.includes("final_candidates");
  if (finance && recruitment) return "finance_recruitment";
  return finance ? "finance" : recruitment ? "recruitment" : "account_team";
}

export const CHOOSE_PORTAL_PATH = "/auth/choose-portal";
