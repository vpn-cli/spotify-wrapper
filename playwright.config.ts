import { defineConfig, devices } from '@playwright/test';

// CI (8c.4 task 7) runs in Playwright's Linux image, like scripts/e2e-docker.sh, so the -linux.png
// screenshot baselines are compared there too.
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  // CI shards by test, so the large phone-review file spreads over the shards.
  fullyParallel: isCI,
  forbidOnly: isCI,
  // No retries anywhere: a flaky test is a bug to fix (rule 12).
  retries: 0,
  workers: 1,
  reporter: isCI ? [['blob'], ['list']] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3100',
    trace: isCI ? 'retain-on-failure' : 'on-first-retry',
    serviceWorkers: 'block',
  },
  expect: {
    toHaveScreenshot: {
      maxDiffPixels: 50,
    },
  },
  projects: [
    {
      name: 'iphone',
      use: {
        ...devices['iPhone 15'],
      },
    },
    {
      name: 'pixel',
      use: {
        ...devices['Pixel 7'],
      },
    },
    {
      name: 'iphone-reduced',
      use: {
        ...devices['iPhone 15'],
        contextOptions: {
          reducedMotion: 'reduce',
        },
      },
    },
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    command: 'npx next dev -p 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      SPOTIFY_LIVE: '0',
      // The holiday looks follow the date. The tests must see the same page every day.
      NEXT_PUBLIC_SEASON: 'off',
      NEXT_DIST_DIR: '.next-e2e',
    },
  },
});
