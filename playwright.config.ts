import { defineConfig, devices } from "@playwright/test";

import {
  E2E_APP_URL,
  E2E_FAKE_GITHUB_PORT,
  E2E_FAKE_GITHUB_URL,
  buildE2EAppEnv,
} from "./tests/e2e/support/test-env";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [["list"], ["html", { open: "never" }]],
  outputDir: "test-results",
  use: {
    baseURL: E2E_APP_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "node tests/e2e/support/fake-github-server.mjs",
      url: `${E2E_FAKE_GITHUB_URL}/health`,
      timeout: 30_000,
      reuseExistingServer: false,
      env: {
        E2E_TEST_MODE: "1",
        E2E_FAKE_GITHUB_PORT: String(E2E_FAKE_GITHUB_PORT),
      },
    },
    {
      command: "node tests/e2e/support/start-app.mjs",
      url: E2E_APP_URL,
      timeout: 180_000,
      reuseExistingServer: false,
      env: buildE2EAppEnv(),
    },
  ],
});
