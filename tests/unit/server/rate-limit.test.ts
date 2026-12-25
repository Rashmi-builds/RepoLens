import { createHmac } from "node:crypto";

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queryMocks = vi.hoisted(() => ({
  consumeRateLimitWindow: vi.fn(),
  deleteExpiredRateLimitWindows: vi.fn(),
}));

vi.mock("@/server/db/queries", () => queryMocks);

import { AppError } from "@/server/http/errors";
import {
  RATE_LIMIT_POLICIES,
  computeRateLimitWindow,
  createRateLimitedError,
  enforceRateLimit,
  getClientIp,
  getRequestRateLimitIdentifier,
  getRetryAfterSeconds,
  hashRateLimitKey,
} from "@/server/http/rate-limit";

const SECRET = "unit-test-session-secret-0123456789abcdef";
const ORIGINAL_ENV = {
  SESSION_SECRET: process.env.SESSION_SECRET,
  VERCEL: process.env.VERCEL,
  RENDER: process.env.RENDER,
};

function restoreEnv(name: keyof typeof ORIGINAL_ENV): void {
  const value = ORIGINAL_ENV[name];
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

describe("rate limiting helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SESSION_SECRET = SECRET;
    delete process.env.VERCEL;
    delete process.env.RENDER;
    queryMocks.deleteExpiredRateLimitWindows.mockResolvedValue(0);
  });

  afterEach(() => {
    delete process.env.VERCEL;
    delete process.env.RENDER;
  });

  afterAll(() => {
    restoreEnv("SESSION_SECRET");
    restoreEnv("VERCEL");
    restoreEnv("RENDER");
  });

  it("computes fixed windows and the retry delay to the next boundary", () => {
    const window = computeRateLimitWindow(1_000_500, 60_000);

    expect(window.windowStart.toISOString()).toBe("1970-01-01T00:16:00.000Z");
    expect(window.expiresAt.toISOString()).toBe("1970-01-01T00:17:00.000Z");
    expect(window.retryAfterSeconds).toBe(20);
    expect(computeRateLimitWindow(1_020_000, 60_000).retryAfterSeconds).toBe(60);
  });

  it("only trusts forwarding headers in recognized deployments", () => {
    const request = new Request("http://localhost:3000/api/analyses", {
      headers: {
        "x-forwarded-for": "203.0.113.7, 10.0.0.1",
        "x-real-ip": "198.51.100.9",
      },
    });

    expect(getClientIp(request)).toBe("local");

    process.env.VERCEL = "1";
    expect(getClientIp(request)).toBe("203.0.113.7");

    delete process.env.VERCEL;
    process.env.RENDER = "true";
    expect(getClientIp(request)).toBe("203.0.113.7");

    const realIpOnly = new Request("http://localhost:3000/api/analyses", {
      headers: { "x-real-ip": "198.51.100.9" },
    });
    expect(getClientIp(realIpOnly)).toBe("198.51.100.9");

    const invalid = new Request("http://localhost:3000/api/analyses", {
      headers: { "x-forwarded-for": "not-an-ip, 999.1.1.1" },
    });
    expect(getClientIp(invalid)).toBe("unknown");
  });

  it("keys requests by verified session first and falls back to client IP", () => {
    const request = new Request("http://localhost:3000/api/analyses");
    expect(getRequestRateLimitIdentifier(request, "session-a")).toBe("session:session-a");
    expect(getRequestRateLimitIdentifier(request, null)).toBe("ip:local");
  });

  it("hashes scope and identifier with HMAC-SHA256 without storing raw values", () => {
    const expected = createHmac("sha256", SECRET)
      .update("api.analyses.list:session:secret-session-id")
      .digest("hex");

    const hash = hashRateLimitKey("api.analyses.list", "session:secret-session-id");

    expect(hash).toBe(expected);
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain("secret-session-id");
    expect(hash).not.toContain(SECRET);
    expect(hashRateLimitKey("api.analyses.status", "session:secret-session-id")).not.toBe(hash);
  });

  it("allows requests within the window and cleans up expired rows on the first hit", async () => {
    queryMocks.consumeRateLimitWindow.mockResolvedValueOnce(1);
    const policy = { scope: "test.limit", limit: 2, windowMs: 60_000 };
    const nowMs = 1_000_500;

    await enforceRateLimit(policy, "ip:203.0.113.7", nowMs);

    expect(queryMocks.consumeRateLimitWindow).toHaveBeenCalledWith({
      scope: "test.limit",
      keyHash: createHmac("sha256", SECRET).update("test.limit:ip:203.0.113.7").digest("hex"),
      windowStart: new Date("1970-01-01T00:16:00.000Z"),
      expiresAt: new Date("1970-01-01T00:17:00.000Z"),
    });
    expect(queryMocks.deleteExpiredRateLimitWindows).toHaveBeenCalledWith(new Date(nowMs));
  });

  it("returns a safe 429 AppError with Retry-After when the window is exhausted", async () => {
    queryMocks.consumeRateLimitWindow.mockResolvedValueOnce(3);
    const policy = { scope: "test.limit", limit: 2, windowMs: 60_000 };

    let caught: unknown;
    try {
      await enforceRateLimit(policy, "session-1", 1_000_500);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AppError);
    const appError = caught as AppError;
    expect(appError).toMatchObject({
      status: 429,
      code: "RATE_LIMITED",
      retryable: true,
      message: "Too many requests. Please try again in 20 seconds.",
      headers: { "Retry-After": "20" },
    });
    expect(getRetryAfterSeconds(appError)).toBe(20);
    expect(queryMocks.deleteExpiredRateLimitWindows).not.toHaveBeenCalled();
  });

  it("does not fail requests when expired-row cleanup fails", async () => {
    queryMocks.consumeRateLimitWindow.mockResolvedValueOnce(1);
    queryMocks.deleteExpiredRateLimitWindows.mockRejectedValueOnce(new Error("cleanup failed"));

    await expect(
      enforceRateLimit({ scope: "test.limit", limit: 1, windowMs: 60_000 }, "session-1"),
    ).resolves.toBeUndefined();
  });

  it("defines bounded policies for APIs and actions", () => {
    expect(RATE_LIMIT_POLICIES.createAnalysis).toMatchObject({ limit: 10, windowMs: 60_000 });
    expect(RATE_LIMIT_POLICIES.generateAiInsights.windowMs).toBe(300_000);
    expect(new Set(Object.values(RATE_LIMIT_POLICIES).map((policy) => policy.scope)).size).toBe(
      Object.keys(RATE_LIMIT_POLICIES).length,
    );
    expect(getRetryAfterSeconds(createRateLimitedError(0))).toBe(1);
  });
});
