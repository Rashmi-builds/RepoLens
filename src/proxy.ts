import { randomBytes } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { buildSecurityHeaders } from "@/lib/security-headers";

function createNonce(): string {
  return randomBytes(18).toString("base64url");
}

function isHttpsRequest(request: NextRequest): boolean {
  if (request.nextUrl.protocol === "https:") return true;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return forwardedProto?.toLowerCase() === "https";
}

export function proxy(request: NextRequest) {
  const nonce = createNonce();
  const securityHeaders = buildSecurityHeaders({
    nonce,
    isDevelopment: process.env.NODE_ENV === "development",
    isHttps: isHttpsRequest(request),
  });

  // Next.js reads the nonce from the request CSP header and applies it to its
  // framework scripts and generated inline styles while rendering the page.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", securityHeaders["Content-Security-Policy"]);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  for (const [name, value] of Object.entries(securityHeaders)) {
    if (value) response.headers.set(name, value);
  }

  return response;
}

export const config = {
  matcher: [
    {
      // Apply security headers to pages, API routes, and server actions while
      // leaving static files and generated assets untouched. Prefetch
      // requests are skipped as recommended by the Next.js CSP guide.
      source: "/((?!_next/static|_next/image|favicon.ico|brand/|theme-init.js|icon.svg).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
