import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-pool-workers';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const migrationsDir = fileURLToPath(new URL('./migrations', import.meta.url));

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        // Tests run as development with the fake driver (TESTING.md section 4). Production
        // combinations are built per test as env objects (US-088-AC5).
        bindings: {
          ENVIRONMENT: 'development',
          GOOGLE_DRIVER: 'fake',
          PUBLIC_BASE_URL: 'http://localhost:8787',
          RATE_SALT: 'test-salt-not-a-secret',
          // US-091-AC2: every migration, applied by test/setup/apply-migrations.ts before each file.
          TEST_MIGRATIONS: await readD1Migrations(migrationsDir),
        },
      },
    })),
  ],
  test: {
    include: ['test/**/*.test.ts'],
    setupFiles: ['./test/setup/apply-migrations.ts'],
  },
});
