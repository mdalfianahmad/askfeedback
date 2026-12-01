import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from './helpers.ts';

interface Project {
  name: string;
  use: { browserName?: string; defaultBrowserType?: string; isMobile?: boolean; viewport?: { width: number }; userAgent?: string };
}
interface Config {
  projects: Project[];
  webServer: { command: string; url?: string; reuseExistingServer?: boolean };
  testDir?: string;
}

const engine = (p: Project) => p.use.browserName ?? p.use.defaultBrowserType;

describe('Playwright suites', () => {
  it('US-085-AC3: audience suite runs WebKit with iPhone 13 and Chromium with Pixel 7', async () => {
    const { devices } = await import('@playwright/test');
    const cfg = (await import('../../e2e/audience/playwright.config.ts')).default as Config;
    const byName = Object.fromEntries(cfg.projects.map((p) => [p.name, p]));
    expect(Object.keys(byName).sort()).toEqual(['chromium-pixel-7', 'webkit-iphone-13']);
    expect(engine(byName['webkit-iphone-13']!)).toBe('webkit');
    expect(byName['webkit-iphone-13']!.use.userAgent).toBe(devices['iPhone 13'].userAgent);
    expect(byName['webkit-iphone-13']!.use.viewport).toEqual(devices['iPhone 13'].viewport);
    expect(engine(byName['chromium-pixel-7']!)).toBe('chromium');
    expect(byName['chromium-pixel-7']!.use.userAgent).toBe(devices['Pixel 7'].userAgent);
  });

  it('US-085-AC3: audience suite serves the production build with wrangler dev and the fake driver', async () => {
    const cfg = (await import('../../e2e/audience/playwright.config.ts')).default as Config;
    expect(cfg.webServer.command).toMatch(/npm run dev:relay/);
    expect(cfg.webServer.command).toContain('GOOGLE_DRIVER:fake');
    expect(cfg.webServer.command).toContain('ENVIRONMENT:development');
    expect(cfg.webServer.command).not.toMatch(/vite(?! build)/);
    expect(cfg.webServer.reuseExistingServer).toBe(false);
    const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
    expect(pkg.scripts['test:e2e:audience']).toMatch(/^npm run build:audience && playwright test --config e2e\/audience/);
  });
});

describe('desktop Playwright suite', () => {
  it('US-084-AC1: desktop suite runs WebKit and Chromium projects', async () => {
    const cfg = (await import('../../e2e/desktop/playwright.config.ts')).default as Config;
    const engines = cfg.projects.map(engine).sort();
    expect(engines).toEqual(['chromium', 'webkit']);
  });

  it('US-084-AC1: desktop suite runs against vite preview of the production build', async () => {
    const cfg = (await import('../../e2e/desktop/playwright.config.ts')).default as Config;
    expect(cfg.webServer.command).toMatch(/vite preview|npm run preview/);
    expect(cfg.webServer.command).not.toMatch(/\bvite\s*$|npm run dev/);
    expect(cfg.webServer.url).toContain('4173');
    expect(cfg.webServer.reuseExistingServer).toBe(false);
    const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
    expect(pkg.scripts['test:e2e:desktop']).toMatch(/^npm run build:desktop && playwright test --config e2e\/desktop/);
  });
});
