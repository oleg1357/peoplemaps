import { defineConfig, devices } from "@playwright/test";

// End-to-end tests drive the site in demo mode: no .env.local is needed, the
// seeded demo data lives in localStorage, and every test starts from it.
// The dev server is reused when it is already running (Run in the app).

const PORT = 3000;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // The demo stores its data per browser origin, so tests must not share one.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // Pages compile on first visit in dev mode, which is slower than a build.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Locally, use the Chrome already installed (no browser download);
        // CI installs Playwright's own Chromium instead.
        channel: process.env.CI ? undefined : "chrome",
      },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
