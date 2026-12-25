import { createHmac, randomUUID } from "node:crypto";

import type { BrowserContext } from "@playwright/test";

import { E2E_APP_URL, E2E_SESSION_COOKIE_NAME, E2E_SESSION_SECRET } from "./test-env";

export type TestSession = {
  sessionId: string;
  cookieValue: string;
  cookieHeader: string;
};

export function signSessionId(sessionId: string): string {
  const signature = createHmac("sha256", E2E_SESSION_SECRET).update(sessionId).digest("base64url");
  return `${sessionId}.${signature}`;
}

export function createTestSession(sessionId = randomUUID()): TestSession {
  const cookieValue = signSessionId(sessionId);
  return {
    sessionId,
    cookieValue,
    cookieHeader: `${E2E_SESSION_COOKIE_NAME}=${cookieValue}`,
  };
}

export async function addTestSessionCookie(
  context: BrowserContext,
  session: TestSession,
): Promise<void> {
  await context.addCookies([
    {
      name: E2E_SESSION_COOKIE_NAME,
      value: session.cookieValue,
      url: E2E_APP_URL,
    },
  ]);
}

export function computeRateLimitKeyHash(scope: string, identifier: string): string {
  return createHmac("sha256", E2E_SESSION_SECRET).update(`${scope}:${identifier}`).digest("hex");
}
