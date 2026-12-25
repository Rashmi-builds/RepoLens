import { expect, test } from "@playwright/test";

import { seedRateLimitWindow } from "./support/database";
import { createTestSession } from "./support/session";

test("returns a safe 429 response with Retry-After for rate-limited history requests", async ({
  request,
}) => {
  const session = createTestSession();
  await seedRateLimitWindow({
    scope: "api.analyses.list",
    identifier: `session:${session.sessionId}`,
    requestCount: 60,
    windowMs: 60_000,
  });

  const response = await request.get("/api/analyses", {
    headers: { accept: "application/json", cookie: session.cookieHeader },
  });
  expect(response.status()).toBe(429);
  expect(response.headers()["cache-control"]).toBe("no-store");

  const retryAfter = Number(response.headers()["retry-after"]);
  expect(Number.isInteger(retryAfter)).toBe(true);
  expect(retryAfter).toBeGreaterThan(0);

  const body = (await response.json()) as {
    error: { code: string; message: string; retryable: boolean };
  };
  expect(body.error.code).toBe("RATE_LIMITED");
  expect(body.error.message).toContain("Too many requests");
  expect(body.error.retryable).toBe(true);
});
