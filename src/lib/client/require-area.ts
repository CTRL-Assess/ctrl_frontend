import "server-only";

import { BffAuthError } from "@/lib/auth/bff-route-errors";
import { areaLabel, toClientAreas, type ClientArea } from "@/lib/client/areas";
import type { FirebaseDomainUserContext } from "@/lib/firebase-domain-api";

/**
 * The backend checks this on every request. Routes that answer from a cache
 * have to check it too, or an answer from before the change could be sent.
 */
export function requireClientArea(
  context: FirebaseDomainUserContext,
  area: ClientArea,
): void {
  if (!toClientAreas(context.clientAreas).includes(area)) {
    throw new BffAuthError(`You don't have access to ${areaLabel(area)}.`, 403);
  }
}
