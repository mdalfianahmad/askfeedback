// INSTALL.md (US-080-AC3, US-083-AC1): install, update and uninstall on each OS, each marked verified or unverified.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repo } from './helpers.ts';

const FILE = join(repo, 'INSTALL.md');
const doc = () => readFileSync(FILE, 'utf8');

/** The body under a `## <title>` heading, up to the next `## `. */
function section(md: string, title: string): string {
  const m = new RegExp(`^## ${title}\\s*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(md);
  return m?.[1] ?? '';
}
/** The body under a `### <title>` heading inside a section, up to the next `### ` or the end. */
function sub(body: string, title: string): string {
  const m = new RegExp(`^### ${title}\\s*$([\\s\\S]*?)(?=^### |(?![\\s\\S]))`, 'm').exec(body);
  return m?.[1] ?? '';
}
const STATUS = /^\*\*Status:\*\* (unverified|verified on .+, \d{4}-\d{2}-\d{2})\.?$/m;
/** Words that only appear when the text describes an OS screen or its wording. */
const OS_SCREEN = /Gatekeeper|Open Anyway|Privacy & Security|SmartScreen|More info|Run anyway|User Account Control|Always Allow|Apps & features|Installed apps|“[^”]+”/;

describe('US-080-AC3 INSTALL.md', () => {
  it('US-080-AC3: exists with macOS and Windows sections, each with Install, Update and Uninstall', () => {
    expect(existsSync(FILE)).toBe(true);
    for (const os of ['macOS', 'Windows']) {
      const body = section(doc(), os);
      expect(body.length, os).toBeGreaterThan(200);
      for (const part of ['Install', 'Update', 'Uninstall']) expect(sub(body, part).trim().length, `${os} › ${part}`).toBeGreaterThan(80);
    }
  });

  it('US-080-AC3: each of the six procedures carries a status line: "verified on <OS version>, <date>" or "unverified"', () => {
    for (const os of ['macOS', 'Windows']) {
      for (const part of ['Install', 'Update', 'Uninstall']) expect(sub(section(doc(), os), part), `${os} › ${part}`).toMatch(STATUS);
    }
  });

  it('US-080-AC3: every line that describes an OS screen or quotes its wording is marked unverified until a person checks it', () => {
    const lines = doc()
      .split('\n')
      .filter((l) => OS_SCREEN.test(l));
    expect(lines.length).toBeGreaterThan(5);
    for (const l of lines) expect(l, l).toMatch(/\(unverified\)|\(verified on .+, \d{4}-\d{2}-\d{2}\)/);
  });

  it('US-080-AC3: the status rules catch a missing or malformed mark (rule self-test)', () => {
    expect('**Status:** unverified.').toMatch(STATUS);
    expect('**Status:** verified on macOS 15.2, 2027-01-10.').toMatch(STATUS);
    expect('**Status:** verified').not.toMatch(STATUS);
    expect('**Status:** verified on macOS 15.2').not.toMatch(STATUS);
    expect('Click “Open Anyway”.').toMatch(OS_SCREEN);
  });

  it('US-080-AC3: install names the release files (.dmg, -setup.exe) and where to get them', () => {
    expect(sub(section(doc(), 'macOS'), 'Install')).toMatch(/\.dmg/);
    expect(sub(section(doc(), 'Windows'), 'Install')).toMatch(/-setup\.exe/);
    expect(doc()).toMatch(/github\.com\/mdalfianahmad\/askfeedback\/releases/);
  });
});

describe('US-083-AC1 uninstall and the stored key', () => {
  it('US-083-AC1: each uninstall says the key stays in Keychain / Credential Manager unless "Disconnect this computer" is used first', () => {
    const mac = sub(section(doc(), 'macOS'), 'Uninstall');
    const win = sub(section(doc(), 'Windows'), 'Uninstall');
    expect(mac).toMatch(/Keychain/);
    expect(win).toMatch(/Credential Manager/);
    for (const u of [mac, win]) {
      expect(u).toMatch(/Disconnect this computer/);
      expect(u).toMatch(/stays|remains|kept/i);
    }
  });

  it('US-083-AC1: each uninstall explains how to delete the key entry by hand, naming the entry', () => {
    const mac = sub(section(doc(), 'macOS'), 'Uninstall');
    const win = sub(section(doc(), 'Windows'), 'Uninstall');
    expect(mac).toMatch(/Keychain Access/);
    expect(mac).toMatch(/org\.askfeedback\.desktop/);
    expect(mac).toMatch(/workspace-key/);
    expect(mac).toMatch(/Delete/);
    expect(win).toMatch(/Windows Credentials/);
    expect(win).toMatch(/org\.askfeedback\.desktop/);
    expect(win).toMatch(/Remove/);
  });

  it('US-083-AC1: the entry names in INSTALL.md are the ones the app uses', () => {
    const rs = readFileSync(join(repo, 'apps/desktop/src-tauri/src/credentials.rs'), 'utf8');
    expect(rs).toMatch(/pub const SERVICE: &str = "org\.askfeedback\.desktop";/);
    expect(rs).toMatch(/pub const ACCOUNT: &str = "workspace-key";/);
  });
});
