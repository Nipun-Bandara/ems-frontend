import { defineConfig, devices } from "@playwright/test";

/**
 * Browser end-to-end suite against the disposable e2e stack (docs/testing.md).
 *
 *   npm run e2e:up      # infra + real backend services + production frontend build, seeded
 *   npm run e2e:smoke   # the small PR suite (@smoke)
 *   npm run e2e:full    # everything; required before a release
 *
 * Every run starts from the seeded snapshot (global setup resets it). Tests run serially in one
 * worker because they share that seeded organisation; each test still creates its own records.
 */
export default defineConfig({
  testDir: "./e2e/tests",
  outputDir: "./test-results",
  globalSetup: "./e2e/support/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }], ["junit", { outputFile: "test-results/junit.xml" }]]
    : [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3300",
    // Only a local rehearsal against a self-signed staging certificate sets this.
    ignoreHTTPSErrors: process.env.E2E_IGNORE_HTTPS_ERRORS === "true",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
});
