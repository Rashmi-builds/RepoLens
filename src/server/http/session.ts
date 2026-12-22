import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";

import { getEnv, requireSessionSecret } from "@/env";

export const SESSION_COOKIE_NAME = "repolens_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SessionCookiePayload = {
  name: string;
  value: string;
  options: {
    httpOnly: true;
    sameSite: "lax";
    secure: boolean;
    path: string;
    maxAge: number;
  };
};

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function signSessionId(sessionId: string, secret: string): string {
  return createHmac("sha256", secret).update(sessionId).digest("base64url");
}

function encodeSessionCookie(sessionId: string): string {
  const secret = requireSessionSecret();
  return `${sessionId}.${signSessionId(sessionId, secret)}`;
}

function decodeSessionCookie(rawValue: string, secret: string): string | null {
  const separator = rawValue.lastIndexOf(".");
  if (separator <= 0 || separator === rawValue.length - 1) return null;

  const sessionId = rawValue.slice(0, separator);
  const signature = rawValue.slice(separator + 1);
  if (!isUuid(sessionId)) return null;

  const expectedSignature = signSessionId(sessionId, secret);
  const actual = Buffer.from(signature, "utf8");
  const expected = Buffer.from(expectedSignature, "utf8");
  if (actual.length !== expected.length) return null;

  return timingSafeEqual(actual, expected) ? sessionId : null;
}

function sessionCookieOptions(): SessionCookiePayload["options"] {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(getEnv().NEXT_PUBLIC_APP_URL).protocol === "https:",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export async function getExistingSessionId(): Promise<string | null> {
  const cookieStore = await cookies();
  const rawValue = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawValue) return null;

  return decodeSessionCookie(rawValue, requireSessionSecret());
}

export async function getOrCreateSession(): Promise<{
  sessionId: string;
  cookie: SessionCookiePayload | null;
}> {
  const existingSessionId = await getExistingSessionId();
  if (existingSessionId) {
    return { sessionId: existingSessionId, cookie: null };
  }

  const sessionId = randomUUID();
  return {
    sessionId,
    cookie: {
      name: SESSION_COOKIE_NAME,
      value: encodeSessionCookie(sessionId),
      options: sessionCookieOptions(),
    },
  };
}
