import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Local test account and port. The file is gitignored; in CI it is absent and the variables come from the job.
const ENV_FILE = "playwright/.auth/e2e.env";
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

// 4321 is Astro's default. The dev server uses it too, so set E2E_PORT to a free one:
// otherwise the tests silently run against whatever already listens there.
const PORT = Number(process.env.E2E_PORT ?? 4321);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      // The organizer runs the evening on a phone (PRD, Non-Functional Requirements).
      name: "phone",
      use: { ...devices["Pixel 7"], storageState: "playwright/.auth/user.json" },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Astro 7 moves the preview into the background when an AI agent starts it, and Playwright would lose the process.
    env: { ASTRO_PREVIEW_BACKGROUND: "1" },
  },
});
