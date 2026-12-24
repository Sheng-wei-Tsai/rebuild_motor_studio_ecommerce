import { defineConfig, devices } from "@playwright/test";

// Set PW_PORT to run suites from several worktrees at once.
const url = `http://127.0.0.1:${process.env.PW_PORT ?? 3107}`;

export default defineConfig({
  // Order and workshop scenarios share one in-memory shop.
  workers: 1,
  testDir: "./tests/e2e",
  timeout: 30_000,
  expect: {
    timeout: 12_000,
  },
  use: {
    baseURL: url,
    trace: "on-first-retry",
  },
  webServer: {
    command: "python3 scripts/hfd-test-server.py",
    url,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
        // Chromium can fail Page.captureScreenshot after closing the WebGL
        // workshop. Keep WebGL enabled and composite desktop frames in software.
        launchOptions: { args: ["--disable-gpu-compositing"] },
      },
    },
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
