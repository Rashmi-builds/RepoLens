import { expect, test } from "@playwright/test";

import { seedLegacyCompletedReport, seedRateLimitWindow } from "./support/database";
import { addTestSessionCookie, createTestSession } from "./support/session";

test("runs deterministic analysis from a legacy report and refreshes the report", async ({
  browser,
}) => {
  const session = createTestSession();
  const { reportId, fullName } = await seedLegacyCompletedReport(session.sessionId);
  const context = await browser.newContext();

  try {
    await addTestSessionCookie(context, session);
    const page = await context.newPage();
    await page.goto(`/report/${reportId}`);

    await expect(page.getByRole("heading", { level: 1, name: fullName })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Deterministic analysis has not been run" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Run deterministic analysis" }).click();
    await expect(page.getByRole("heading", { name: "Analysis & score" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Matched findings" })).toBeVisible();
    await expect(page.getByText("js/eval").first()).toBeVisible();
    await expect(page.getByText("src/legacy.js").first()).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { name: "Matched findings" })).toBeVisible();
    await expect(page.getByText("js/eval").first()).toBeVisible();
    await expect(page.getByText("src/legacy.js").first()).toBeVisible();
  } finally {
    await context.close();
  }
});

test("shows rate-limit feedback in the deterministic analysis action", async ({ browser }) => {
  const session = createTestSession();
  const { reportId, fullName } = await seedLegacyCompletedReport(session.sessionId);
  await seedRateLimitWindow({
    scope: "action.report.analyze",
    identifier: `session:${session.sessionId}`,
    requestCount: 30,
    windowMs: 60_000,
  });

  const context = await browser.newContext();
  try {
    await addTestSessionCookie(context, session);
    const page = await context.newPage();
    await page.goto(`/report/${reportId}`);

    await expect(page.getByRole("heading", { level: 1, name: fullName })).toBeVisible();
    await page.getByRole("button", { name: "Run deterministic analysis" }).click();
    await expect(page.getByRole("alert")).toContainText("Too many requests. Please try again in");

    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Deterministic analysis has not been run" }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("reports a failed ingestion for a private repository", async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("Public GitHub repository URL")
    .fill("https://github.com/repolens-e2e/private-app");

  const createResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/analyses") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Analyze repository" }).click();
  const createResponse = await createResponsePromise;
  expect(createResponse.status()).toBe(202);
  const payload = (await createResponse.json()) as { report: { id: string } };

  await expect(page.getByRole("alert")).toContainText("Only public repositories can be analyzed.");

  await page.goto(`/report/${payload.report.id}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "repolens-e2e/private-app" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ingestion failed" })).toBeVisible();
  await expect(page.getByText("Only public repositories can be analyzed.").first()).toBeVisible();
});
