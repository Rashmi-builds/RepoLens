import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";

import { requireSessionSecret } from "@/env";
import { consumeRateLimitWindow, deleteExpiredRateLimitWindows } from "@/server/db/queries";
import { AppError } from "@/server/http/errors";

export type RateLimitPolicy = {
  scope: string;
  limit: number;
  windowMs: number;
};

export const RATE_LIMIT_POLICIES = {
  createAnalysis: { scope: "api.analyses.create", limit: 10, windowMs: 60_000 },
  listHistory: { scope: "api.analyses.list", limit: 60, windowMs: 60_000 },
  pollStatus: { scope: "api.analyses.status", limit: 120, windowMs: 60_000 },
  runDeterministicAnalysis: { scope: "action.report.analyze", limit: 30, windowMs: 60_000 },
  generateAiInsights: { scope: "action.report.ai-insights", limit: 10, windowMs: 300_000 },
} as const satisfies Record<string, RateLimitPolicy>;

export function isTrustedProxyDeployment(): boolean {
  return process.env.VERCEL === "1" || process.env.RENDER === "true";
}

/**
 * Only trust forwarding headers on recognized deployments. Local and unknown
 * environments share one bucket instead of accepting spoofed IPs.
 */
export function getClientIp(request: Request): string {
  if (!isTrustedProxyDeployment()) return "local";

  const forwarded = request.headers.get("x-forwarded-for");
  const candidates = [...(forwarded?.split(",") ?? []), request.headers.get("x-real-ip") ?? ""];

  for (const candidate of candidates) {
    const value = candidate.trim();
    if (value && isIP(value) !== 0) return value;
  }

  return "unknown";
}

export function getRequestRateLimitIdentifier(request: Request, sessionId: string | null): string {
  return sessionId ? `session:${sessionId}` : `ip:${getClientIp(request)}`;
}

export function computeRateLimitWindow(
  nowMs: number,
  windowMs: number,
): { windowStart: Date; expiresAt: Date; retryAfterSeconds: number } {
  const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
  const windowEndMs = windowStartMs + windowMs;

  return {
    windowStart: new Date(windowStartMs),
    expiresAt: new Date(windowEndMs),
    retryAfterSeconds: Math.max(1, Math.ceil((windowEndMs - nowMs) / 1000)),
  };
}

export function hashRateLimitKey(scope: string, identifier: string): string {
  return createHmac("sha256", requireSessionSecret())
    .update(`${scope}:${identifier}`)
    .digest("hex");
}

export function createRateLimitedError(retryAfterSeconds: number): AppError {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds));

  return new AppError({
    status: 429,
    code: "RATE_LIMITED",
    message: `Too many requests. Please try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`,
    retryable: true,
    headers: { "Retry-After": String(seconds) },
  });
}

export function getRetryAfterSeconds(error: AppError): number | undefined {
  const rawValue = new Headers(error.headers).get("Retry-After");
  if (!rawValue) return undefined;

  const seconds = Number(rawValue);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

export async function enforceRateLimit(
  policy: RateLimitPolicy,
  identifier: string,
  nowMs = Date.now(),
): Promise<void> {
  const window = computeRateLimitWindow(nowMs, policy.windowMs);
  const keyHash = hashRateLimitKey(policy.scope, identifier);

  const requestCount = await consumeRateLimitWindow({
    scope: policy.scope,
    keyHash,
    windowStart: window.windowStart,
    expiresAt: window.expiresAt,
  });

  if (requestCount === 1) {
    try {
      await deleteExpiredRateLimitWindows(new Date(nowMs));
    } catch {
      // Expired-row cleanup is best-effort and never blocks a request.
    }
  }

  if (requestCount > policy.limit) {
    throw createRateLimitedError(window.retryAfterSeconds);
  }
}
