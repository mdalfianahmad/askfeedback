import { defineConfig, devices } from '@playwright/test';

// Desktop UI suite: `vite preview` of the production build (built by `npm run test:e2e:desktop` first),
// with the CSP from tauri.conf.json sent as a header and Tauri IPC mocked (fixtures.ts).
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
  webServer: {
    command: 'npm run preview --workspace @askfeedback/desktop',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 60_000,
    cwd: '../..',
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
