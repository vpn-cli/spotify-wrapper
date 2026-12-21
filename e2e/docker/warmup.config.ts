import { defineConfig, devices } from '@playwright/test';
import base from '../../playwright.config';

// Not part of the suite. container-run.sh uses it once, when the shader cache of the Docker volume
// is empty (see webkit-warmup.ts). Same dev server and mock mode as the suite.
const server = Array.isArray(base.webServer) ? base.webServer[0] : base.webServer;

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: 'webkit-warmup.ts',
  reporter: [['line']],
  projects: [{ name: 'webkit-warmup', use: { ...devices['iPhone 15'] } }],
  // Playwright starts the server in the folder of the config file; the app is in the repo root.
  webServer: server && { ...server, cwd: process.cwd() },
});
