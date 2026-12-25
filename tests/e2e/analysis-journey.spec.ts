import { expect, test } from "@playwright/test";

import { E2E_REPOSITORY_FULL_NAME, E2E_REPOSITORY_URL } from "./support/test-env";

test("submits a repository, shows progress, and covers report, history, and isolation", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByLabel("Public GitHub repository URL").fill(E2E_REPOSITORY_URL);
  await page.getByRole("button", { name: "Analyze repository" }).click();

  await expect(page.getByText(/Queued for analysis/)).toBeVisible();

  const snapshotSummary = page.getByRole("region", { name: "Repository snapshot summary" });
  await expect(snapshotSummary).toBeVisible({ timeout: 20_000 });
  await expect(snapshotSummary).toContainText(E2E_REPOSITORY_FULL_NAME);
  await expect(snapshotSummary).toContainText("source files saved");

  await snapshotSummary.getByRole("link", { name: "View repository report" }).click();
  await expect(page).toHaveURL(/\/report\/[0-9a-f-]{36}$/);
  const reportUrl = page.url();

  await expect(
    page.getByRole("heading", { level: 1, name: E2E_REPOSITORY_FULL_NAME }),
  ).toBeVisible();
  await expect(page.getByText("Repository ingested").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Analysis & score" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Matched findings" })).toBeVisible();
  await expect(page.getByText("js/eval").first()).toBeVisible();
  await expect(page.getByText("src/legacy.js").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stored source files" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI explanations are optional" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Generate AI explanations" })).toHaveCount(0);

  const findingsSearch = page.getByLabel("Search findings");
  await findingsSearch.fill("eval");
  await expect(page.getByText(/Showing 1 of \d+ findings/)).toBeVisible();
  await page.getByRole("button", { name: "By file" }).click();
  await expect(page.getByRole("button", { name: "By file" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("link", { name: "Dashboard", exact: true }).first().click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Repository dashboard" })).toBeVisible();
  const totalReportsCard = page.locator("dl > div").filter({ hasText: "Total reports" });
  await expect(totalReportsCard.locator("dd").first()).toHaveText("1");
  await expect(
    page.getByRole("link", { name: `View report for ${E2E_REPOSITORY_FULL_NAME}` }),
  ).toBeVisible();

  await page.getByRole("link", { name: "View analysis history" }).click();
  await expect(page).toHaveURL(/\/dashboard\/history/);
  await expect(page.getByRole("heading", { level: 1, name: "Analysis history" })).toBeVisible();

  const reportList = page.getByRole("list", { name: "Repository analysis reports" });
  await expect(reportList).toContainText(E2E_REPOSITORY_FULL_NAME);
  await expect(reportList).toContainText("Repository ingested");
  await expect(reportList).toContainText("Analysis completed");
  await expect(reportList).toContainText("Score:");

  await page.getByLabel("Search repositories").fill("sample");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/q=sample/);
  await expect(reportList).toContainText(E2E_REPOSITORY_FULL_NAME);

  await page.getByLabel("Search repositories").fill("no-such-repository");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("heading", { name: "No reports match these filters" })).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).first().click();
  await expect(reportList).toContainText(E2E_REPOSITORY_FULL_NAME);

  await page.goto("/dashboard/history?status=bogus");
  await expect(page.getByText("These history filters are invalid")).toBeVisible();

  const isolatedContext = await browser.newContext();
  try {
    const isolatedPage = await isolatedContext.newPage();
    await isolatedPage.goto(reportUrl);
    await expect(isolatedPage.getByRole("heading", { name: "Report not found" })).toBeVisible();

    await isolatedPage.goto("/dashboard");
    await expect(
      isolatedPage.getByRole("heading", { level: 1, name: "Repository dashboard" }),
    ).toBeVisible();
    await expect(isolatedPage.getByRole("heading", { name: "No analyses yet" })).toBeVisible();
  } finally {
    await isolatedContext.close();
  }
});
