// Config tests for the main window and plugin permissions (read from src-tauri).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const tauriDir = join(import.meta.dirname, '..', 'src-tauri');
const conf = JSON.parse(readFileSync(join(tauriDir, 'tauri.conf.json'), 'utf8'));
const cap = (name: string) => JSON.parse(readFileSync(join(tauriDir, 'capabilities', `${name}.json`), 'utf8'));

describe('main window config', () => {
  it('US-086-AC1: the main window opens at 1280×800 logical, minimum 1024×640, resizable', () => {
    const main = conf.app.windows.find((w: { label: string }) => w.label === 'main');
    expect(main).toMatchObject({ width: 1280, height: 800, minWidth: 1024, minHeight: 640, resizable: true });
  });

  it('US-001-AC4: the main window may write the clipboard; QR windows may not; nobody may read it', () => {
    expect(cap('default').permissions).toContain('clipboard-manager:allow-write-text');
    const all = [...cap('default').permissions, ...cap('qr').permissions].map(String);
    expect(all.filter((p) => p.startsWith('clipboard-manager:') && p !== 'clipboard-manager:allow-write-text')).toEqual([]);
    expect(cap('qr').permissions).not.toContain('clipboard-manager:allow-write-text');
  });
});
