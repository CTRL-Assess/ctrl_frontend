import { NextResponse } from "next/server";

import { createDomainApi } from "@/lib/domain-api";
import {
  parseInvitationEmail,
  parseInvitationLinkType,
  parseInvitationToken,
} from "@/lib/firebase-provisioning-contracts";
import { rejectRateLimitedMutation } from "@/lib/security/api-rate-limit";
import { rejectCrossOriginRequest } from "@/lib/security/origin-guard";

const MAX_BODY_BYTES = 2_000;
const NO_STORE = { "cache-control": "no-store" };

/**
 * Whether the person an invitation was sent to already has a login. It only
 * answers for a real invitation link and the email it was sent to, so it can't
 * be used to find out who has an account.
 */
export async function POST(request: Request) {
  const forbidden = rejectCrossOriginRequest(request);
  if (forbidden) return forbidden;
  const rateLimited = await rejectRateLimitedMutation(request, {
    scope: "invited-account-status",
    limit: 60,
    windowMs: 60 * 60 * 1_000,
  });
  if (rateLimited) return rateLimited;

  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Payload too large" },
      { status: 413, headers: NO_STORE },
    );
  }
  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    body = null;
  }

  const type = parseInvitationLinkType(body?.type);
  const token = parseInvitationToken(body?.token);
  const email = parseInvitationEmail(body?.email);
  const unknown = () =>
    NextResponse.json(
      { error: "We couldn't check this invitation" },
      { status: 400, headers: NO_STORE },
    );
  if (!type || !token || !email) return unknown();

  try {
    const { hasAccount, hasName } =
      await createDomainApi().getInvitedAccountStatus(
        type === "candidate" ? "candidate" : "staff",
        { token, email },
      );
    return NextResponse.json(
      { data: { hasAccount, hasName } },
      { headers: NO_STORE },
    );
  } catch {
    // One answer for every failure, so it gives nothing away.
    return unknown();
  }
}
