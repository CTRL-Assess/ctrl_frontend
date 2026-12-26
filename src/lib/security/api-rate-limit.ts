import { isUpstashConfigured, upstashPipeline } from "@/lib/security/upstash-rest";

interface RateLimitState {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  backend: "memory" | "upstash";
}

const buckets = new Map<string, RateLimitState>();
const MAX_MEMORY_BUCKETS = 10_000;

const toSeconds = (ms: number) => Math.max(1, Math.ceil(ms / 1000));

/** Keep Preview rehearsal buckets from colliding with production counters. */
function rateLimitEnvPrefix(): string {
  return process.env.VERCEL_ENV || process.env.NODE_ENV || "local";
}

function scopedRateLimitKey(key: string): string {
  return `${rateLimitEnvPrefix()}:${key}`;
}

/*
 * Upstash must not hold personal data. Bucket keys contain user ids and client
 * IP addresses, so only a keyed one-way hash of the key is sent there. Web
 * Crypto keeps this usable from the Edge middleware as well as Node routes.
 */
const RATE_LIMIT_HASH_CONTEXT = "ctrl:rate-limit:v1:";
let rateLimitHmacKey: { secret: string; key: Promise<CryptoKey> } | null = null;

function rateLimitHmacKeyFor(secret: string): Promise<CryptoKey> {
  if (rateLimitHmacKey?.secret !== secret) {
    rateLimitHmacKey = {
      secret,
      key: crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      ),
    };
  }
  return rateLimitHmacKey.key;
}

/**
 * Opaque Upstash key for a rate-limit bucket, or null when no server secret is
 * available (the caller then stays in memory rather than store a readable key).
 */
export async function hashRateLimitKey(key: string): Promise<string | null> {
  const secret = process.env.NEXTAUTH_SECRET?.trim();
  if (!secret) {
    return null;
  }
  const signature = await crypto.subtle.sign(
    "HMAC",
    await rateLimitHmacKeyFor(secret),
    new TextEncoder().encode(`${RATE_LIMIT_HASH_CONTEXT}${key}`),
  );
  // 128 bits is ample to keep buckets apart and reveals nothing about the input.
  return Array.from(new Uint8Array(signature).slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * Invitation / Firebase account provisioning is abuse-sensitive but also easy
 * to burn through during Preview rehearsal (retries, shared NAT, failed
 * backend round-trips). Production stays tight; Preview is loftier.
 */
export function accountProvisioningRateLimit(): {
  limit: number;
  windowMs: number;
} {
  const windowMs = 60 * 60 * 1_000;
  if (process.env.VERCEL_ENV === "preview") {
    return { limit: 30, windowMs };
  }
  return { limit: 10, windowMs };
}

export const extractClientIp = (request: Request): string => {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
};

const applyMemoryRateLimit = ({
  key,
  limit,
  windowMs,
}: {
  key: string;
  limit: number;
  windowMs: number;
}): RateLimitResult => {
  const now = Date.now();

  // Prevent unbounded memory growth when the distributed backend is unavailable.
  if (buckets.size >= MAX_MEMORY_BUCKETS) {
    for (const [bucketKey, state] of buckets) {
      if (state.resetAt <= now) buckets.delete(bucketKey);
    }
    if (buckets.size >= MAX_MEMORY_BUCKETS) {
      const oldestKey = buckets.keys().next().value as string | undefined;
      if (oldestKey) buckets.delete(oldestKey);
    }
  }

  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: toSeconds(windowMs),
      backend: "memory",
    };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds: toSeconds(current.resetAt - now),
      backend: "memory",
    };
  }

  current.count += 1;
  buckets.set(key, current);

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - current.count),
    retryAfterSeconds: toSeconds(current.resetAt - now),
    backend: "memory",
  };
};

const applyUpstashRateLimit = async ({
  key,
  limit,
  windowMs,
}: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> => {
  if (!isUpstashConfigured()) {
    return applyMemoryRateLimit({ key, limit, windowMs });
  }

  const hashedKey = await hashRateLimitKey(key).catch(() => null);
  if (!hashedKey) {
    return applyMemoryRateLimit({ key, limit, windowMs });
  }

  const redisKey = `rate:${hashedKey}`;
  const results = await upstashPipeline([
    ["INCR", redisKey],
    ["PEXPIRE", redisKey, windowMs, "NX"],
    ["PTTL", redisKey],
  ]);

  if (!results) {
    return applyMemoryRateLimit({ key, limit, windowMs });
  }

  const count = Number(results[0] ?? 0);
  if (!Number.isFinite(count) || count <= 0) {
    return applyMemoryRateLimit({ key, limit, windowMs });
  }

  const ttlMs =
    typeof results[2] === "number" && results[2] > 0 ? results[2] : windowMs;

  if (count > limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds: toSeconds(ttlMs),
      backend: "upstash",
    };
  }

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: toSeconds(ttlMs),
    backend: "upstash",
  };
};

export const applyRateLimit = async ({
  key,
  limit,
  windowMs,
}: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> =>
  applyUpstashRateLimit({
    key: scopedRateLimitKey(key),
    limit,
    windowMs,
  });

/**
 * Shared mutation limiter for BFF routes. Use the authenticated user id when it
 * is already available so colleagues on one corporate network do not share a bucket.
 */
export async function rejectRateLimitedMutation(
  request: Request,
  {
    scope,
    actorId,
    limit = 60,
    windowMs = 60_000,
  }: { scope: string; actorId?: string | number | null; limit?: number; windowMs?: number },
) {
  const identity = actorId ? `user:${String(actorId)}` : `ip:${extractClientIp(request)}`;
  const result = await applyRateLimit({
    key: `mutation:${scope}:${identity}`,
    limit,
    windowMs,
  });

  if (result.allowed) return null;

  const { NextResponse } = await import("next/server");
  return NextResponse.json(
    { error: "Too many requests. Wait a moment and try again." },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}

/** Soft GET limits for heavy portal screen aggregates (per user + org). */
export async function rejectRateLimitedPortalRead(
  request: Request,
  {
    scope,
    actorId,
    organizationId,
    limit = 30,
    windowMs = 60_000,
  }: {
    scope: string;
    actorId?: string | number | null;
    organizationId?: string | null;
    limit?: number;
    windowMs?: number;
  },
) {
  const identity = actorId ? `user:${String(actorId)}` : `ip:${extractClientIp(request)}`;
  const orgScope = organizationId ? `:org:${organizationId}` : "";
  const result = await applyRateLimit({
    key: `portal-read:${scope}:${identity}${orgScope}`,
    limit,
    windowMs,
  });

  if (result.allowed) return null;

  const { NextResponse } = await import("next/server");
  return NextResponse.json(
    { error: "Too many requests. Wait a moment and try again." },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}
