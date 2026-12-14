import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'on-first-retry',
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
      NEXT_DIST_DIR: '.next-e2e',
    },
  },
});
