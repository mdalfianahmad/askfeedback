import { defineConfig, devices } from '@playwright/test';

// Phone suite: production audience build (built by `npm run test:e2e:audience` first),
// served by `wrangler dev` (local only) with the fake Google driver. The web server first resets the local D1
// (migrations + fixtures), so a fresh checkout or CI runner starts on a migrated, seeded database.
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: { baseURL: 'http://localhost:8787', trace: 'off' },
  projects: [
    { name: 'webkit-iphone-13', use: { ...devices['iPhone 13'] } },
    { name: 'chromium-pixel-7', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run db:reset:local && npm run dev:relay -- --var GOOGLE_DRIVER:fake --var ENVIRONMENT:development',
    url: 'http://localhost:8787/api/health',
    reuseExistingServer: false,
    timeout: 120_000,
    cwd: '../..',
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
