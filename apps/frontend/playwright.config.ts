import { defineConfig, devices } from "@playwright/test";

// Browser tests run against the already-running dev server on :5000 so they
// exercise the real Next.js app (proxy, Server Actions, cookies) rather than a
// mocked shell. Set PW_BASE_URL to point at another origin.
const BASE_URL = process.env.PW_BASE_URL ?? "http://localhost:5000";

export default defineConfig({
  testDir: "./e2e",
  // The recipe flow mutates per-account state, so run serially and never in
  // parallel across files.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  // All three viewports run on Chromium: the iPad profile defaults to WebKit,
  // which is not installed here. The viewport, DPR and touch flags are what the
  // layout actually responds to.
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    {
      name: "tablet",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 810, height: 1080 },
        deviceScaleFactor: 2,
        isMobile: false,
        hasTouch: true,
      },
    },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
