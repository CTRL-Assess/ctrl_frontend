import { NextResponse } from "next/server";
import { readableLockMessage } from "@/lib/commercial-lock";

export class BffAuthError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "BffAuthError";
    this.status = status;
  }
}

export function handleBffRouteError(error: unknown, fallbackMessage = "That didn't work") {
  if (error instanceof BffAuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  const upstreamStatus = getUpstreamErrorStatus(error);
  if (upstreamStatus) {
    return NextResponse.json(
      { error: upstreamMessage(error) ?? fallbackMessage },
      { status: upstreamStatus },
    );
  }

  const message = error instanceof Error ? error.message : fallbackMessage;
  const status =
    message === "Authentication required"
      ? 401
      : message.endsWith(" access required")
        ? 403
        : 500;

  return NextResponse.json({ error: message }, { status });
}

/** The backend's wording for people, without the error's name in front. */
function upstreamMessage(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  return readableLockMessage((error as { detail?: string }).detail ?? error.message);
}

function getUpstreamErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== "object" || !("status" in error)) {
    return null;
  }

  const status = (error as { status?: unknown }).status;
  if (typeof status !== "number" || status < 400 || status > 599) {
    return null;
  }

  return status;
}
