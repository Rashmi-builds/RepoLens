import { expect, test } from "@playwright/test";

test("serves strict nonce-based CSP and security headers", async ({ request, page }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);

  const headers = response.headers();
  const csp = headers["content-security-policy"];
  expect(csp).toBeTruthy();
  const nonce = csp?.match(/'nonce-([A-Za-z0-9_-]+)'/)?.[1];
  expect(nonce).toBeTruthy();

  expect(csp).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
  expect(csp).toContain(`style-src 'self' 'nonce-${nonce}'`);
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("img-src 'self' blob: data:");
  expect(csp).toContain("connect-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("base-uri 'self'");
  expect(csp).toContain("form-action 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toContain("'unsafe-inline'");
  expect(csp).not.toContain("'unsafe-eval'");
  expect(csp).not.toContain("upgrade-insecure-requests");

  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["permissions-policy"]).toContain("microphone=()");
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
  expect(headers["strict-transport-security"]).toBeUndefined();
  expect(headers["x-powered-by"]).toBeUndefined();

  const html = await response.text();
  const themeScriptTag = html.match(/<script[^>]*src="\/theme-init\.js"[^>]*>/)?.[0];
  expect(themeScriptTag).toBeTruthy();
  expect(themeScriptTag).toContain(`nonce="${nonce}"`);

  const secondResponse = await request.get("/");
  const secondCsp = secondResponse.headers()["content-security-policy"];
  const secondNonce = secondCsp?.match(/'nonce-([A-Za-z0-9_-]+)'/)?.[1];
  expect(secondNonce).toBeTruthy();
  expect(secondNonce).not.toBe(nonce);

  const notFoundResponse = await request.get("/this-page-does-not-exist");
  expect(notFoundResponse.status()).toBe(404);
  expect(notFoundResponse.headers()["content-security-policy"]).toContain("default-src 'self'");

  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /Understand any repository/ }),
  ).toBeVisible();

  const bodyBackground = await page.evaluate(
    () => window.getComputedStyle(document.body).backgroundColor,
  );
  expect(bodyBackground).not.toBe("rgba(0, 0, 0, 0)");
  await expect.poll(() => page.locator("[style]").count()).toBe(0);

  await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).click();
  expect(consoleErrors.filter((text) => /content security policy|refused to/i.test(text))).toEqual(
    [],
  );
});
