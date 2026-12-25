export type SecurityHeaderOptions = {
  nonce: string;
  isDevelopment: boolean;
  isHttps: boolean;
};

export type SecurityHeaders = {
  "Content-Security-Policy": string;
  "Cross-Origin-Opener-Policy": string;
  "Cross-Origin-Resource-Policy": string;
  "Permissions-Policy": string;
  "Referrer-Policy": string;
  "Strict-Transport-Security"?: string;
  "X-Content-Type-Options": string;
  "X-Frame-Options": string;
};

const PERMISSIONS_POLICY =
  "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()";

const HSTS_VALUE = "max-age=63072000; includeSubDomains";

export function buildContentSecurityPolicy({
  nonce,
  isDevelopment,
  isHttps,
}: SecurityHeaderOptions): string {
  // Scripts rely on a per-request nonce plus 'strict-dynamic' instead of
  // host allowlists. Development needs 'unsafe-eval' for React debugging;
  // production and test builds never receive it.
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

export function buildSecurityHeaders(options: SecurityHeaderOptions): SecurityHeaders {
  const headers: SecurityHeaders = {
    "Content-Security-Policy": buildContentSecurityPolicy(options),
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": PERMISSIONS_POLICY,
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  };

  if (options.isHttps) {
    headers["Strict-Transport-Security"] = HSTS_VALUE;
  }

  return headers;
}
