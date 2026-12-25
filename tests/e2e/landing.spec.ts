import { expect, test } from "@playwright/test";

test.describe("landing page", () => {
  test("renders the analyzer shell and validates the repository URL", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { level: 1, name: /Understand any repository/ }),
    ).toBeVisible();
    const urlInput = page.getByLabel("Public GitHub repository URL");
    await expect(urlInput).toBeVisible();

    await page.getByRole("button", { name: "Analyze repository" }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "Paste a public GitHub repository URL to continue.",
    );

    await urlInput.fill("https://example.com/owner/repository");
    await page.getByRole("button", { name: "Analyze repository" }).click();
    await expect(page.getByRole("alert")).toContainText("Use a GitHub repository link");

    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", { name: /A report you'll actually want to read\./ }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "A complete read on your codebase" }),
    ).toBeVisible();
  });

  test("persists theme selection through the external theme script", async ({ page }) => {
    await page.goto("/");

    const html = page.locator("html");
    await expect(html).toHaveClass(/dark/);
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect(html).not.toHaveClass(/dark/);
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem("repolens-theme")))
      .toBe("light");

    await page.reload();
    await expect(html).not.toHaveClass(/dark/);
    await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();

    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await expect(html).toHaveClass(/dark/);
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem("repolens-theme")))
      .toBe("dark");
  });
});
