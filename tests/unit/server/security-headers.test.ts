import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy, buildSecurityHeaders } from "@/lib/security-headers";

describe("security headers", () => {
  it("builds a strict nonce-based production CSP without unsafe directives", () => {
    const csp = buildContentSecurityPolicy({
      nonce: "test-nonce",
      isDevelopment: false,
      isHttps: false,
    });
    const directives = csp.split("; ");

    expect(directives).toContain("default-src 'self'");
    expect(directives).toContain("script-src 'self' 'nonce-test-nonce' 'strict-dynamic'");
    expect(directives).toContain("style-src 'self' 'nonce-test-nonce'");
    expect(directives).toContain("object-src 'none'");
    expect(directives).toContain("base-uri 'self'");
    expect(directives).toContain("form-action 'self'");
    expect(directives).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("allows eval only in development and upgrades insecure requests only on HTTPS", () => {
    const development = buildContentSecurityPolicy({
      nonce: "dev-nonce",
      isDevelopment: true,
      isHttps: false,
    });
    expect(development).toContain(
      "script-src 'self' 'nonce-dev-nonce' 'strict-dynamic' 'unsafe-eval'",
    );
    expect(development).not.toContain("upgrade-insecure-requests");

    const https = buildContentSecurityPolicy({
      nonce: "prod-nonce",
      isDevelopment: false,
      isHttps: true,
    });
    expect(https).not.toContain("'unsafe-eval'");
    expect(https.split("; ")).toContain("upgrade-insecure-requests");
  });

  it("adds HSTS only for HTTPS and includes the baseline security headers", () => {
    const httpHeaders = buildSecurityHeaders({
      nonce: "nonce-http",
      isDevelopment: false,
      isHttps: false,
    });
    expect(httpHeaders).not.toHaveProperty("Strict-Transport-Security");
    expect(httpHeaders).toMatchObject({
      "Content-Security-Policy": expect.stringContaining("'nonce-nonce-http'"),
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Permissions-Policy": expect.stringContaining("camera=()"),
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
    });

    const httpsHeaders = buildSecurityHeaders({
      nonce: "nonce-https",
      isDevelopment: false,
      isHttps: true,
    });
    expect(httpsHeaders["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains");
  });
});
