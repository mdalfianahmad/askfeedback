import { defineConfig, devices } from '@playwright/test';

// Desktop UI suite: `vite preview` of the production build (built by `npm run test:e2e:desktop` first),
// with the CSP from tauri.conf.json sent as a header and Tauri IPC mocked (fixtures.ts).
// Screens call the real local relay (TESTING.md section 2): `wrangler dev` (local only, fake Google driver)
// on a freshly reset local D1 holding the PRD fixture workspace.
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: { baseURL: 'http://localhost:4173', trace: 'off', viewport: { width: 1280, height: 800 } },
  projects: [
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    {
      command: 'npm run preview --workspace @askfeedback/desktop',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 60_000,
      cwd: '../..',
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: 'npm run db:reset:local && npm run dev:relay -- --var GOOGLE_DRIVER:fake --var ENVIRONMENT:development',
      url: 'http://localhost:8787/api/health',
      reuseExistingServer: false,
      timeout: 180_000,
      cwd: '../..',
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
