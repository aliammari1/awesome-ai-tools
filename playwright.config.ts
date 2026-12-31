import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end + accessibility tests against a production-like static build.
 *
 * Local (private build, system Chromium):
 *   E2E_BASE_URL=http://127.0.0.1:4450 E2E_CHROMIUM=/usr/bin/chromium bunx playwright test
 *   (serve a prebuilt folder yourself, e.g. python3 -m http.server 4450 -d <dist>)
 *
 * CI serves the build already produced by the checks job.
 */
const external = process.env.E2E_BASE_URL;
const port = Number(process.env.E2E_PORT ?? 4321);
const baseURL = external ?? `http://127.0.0.1:${port}`;
const chromium = process.env.E2E_CHROMIUM;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: 'on-first-retry',
    serviceWorkers: 'block',
    // global.css turns on `scroll-behavior: smooth` unless reduced motion is requested, which makes
    // Playwright's own scroll-into-view animate: a click is then aimed at a button still moving and
    // lands on whatever slides under it. Reduced motion makes those scrolls instant.
    reducedMotion: 'reduce',
    launchOptions: chromium
      ? { executablePath: chromium, args: ['--no-sandbox'] }
      : { args: process.env.CI ? ['--no-sandbox'] : [] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: external
    ? undefined
    : {
        command: `${process.env.E2E_PREBUILT === '1' ? '' : 'bun run build && '}bunx astro preview --ignore-lock --host 127.0.0.1 --port ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 600_000,
      },
});
