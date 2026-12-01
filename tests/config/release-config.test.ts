// Release configuration (S10): one version source, bundle settings, the updater plugin, no autostart.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repo } from './helpers.ts';

const DESKTOP = join(repo, 'apps/desktop');
const CONF = join(DESKTOP, 'src-tauri/tauri.conf.json');
const CARGO = join(DESKTOP, 'src-tauri/Cargo.toml');

const read = (p: string) => readFileSync(p, 'utf8');
const json = (p: string) => JSON.parse(read(p));

/** Plain MAJOR.MINOR.PATCH: no pre-release or build suffix, no leading zeros. */
export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** The version Tauri ends up with: a literal, or the `version` of the JSON file the field points at. */
export function resolvedTauriVersion(confPath = CONF): string {
  const v = json(confPath).version as string;
  if (typeof v !== 'string') throw new Error('tauri.conf.json has no version');
  return v.endsWith('.json') ? (json(join(dirname(confPath), v)).version as string) : v;
}

/** `version` in the [package] table of a Cargo.toml. */
export function cargoPackageVersion(toml: string): string | undefined {
  const pkg = /^\[package\]\s*$([\s\S]*?)(?=^\[)/m.exec(toml)?.[1] ?? '';
  return /^version\s*=\s*"([^"]+)"\s*$/m.exec(pkg)?.[1];
}

describe('US-082-AC6 one version source', () => {
  it('US-082-AC6: package.json, the resolved tauri.conf.json version and Cargo.toml are equal and plain MAJOR.MINOR.PATCH', () => {
    const pkg = json(join(DESKTOP, 'package.json')).version as string;
    expect(pkg).toMatch(SEMVER);
    expect(json(CONF).version, 'tauri.conf.json reads the version from package.json').toBe('../package.json');
    expect(resolvedTauriVersion()).toBe(pkg);
    expect(cargoPackageVersion(read(CARGO))).toBe(pkg);
  });

  it('US-082-AC6: the version rule refuses pre-release and build suffixes, leading zeros and partial versions', () => {
    for (const ok of ['0.1.0', '1.0.0', '10.20.30']) expect(ok, ok).toMatch(SEMVER);
    for (const bad of ['1.0.0-beta.1', '1.0.0+build', '01.0.0', '1.0', 'v1.0.0', '1.0.0 ', '']) expect(bad, bad).not.toMatch(SEMVER);
  });

  it('US-082-AC6: the Cargo.toml reader takes [package] version, not a dependency version', () => {
    const toml = '[package]\nname = "x"\nversion = "1.2.3"\n\n[dependencies]\nfoo = { version = "9.9.9" }\n';
    expect(cargoPackageVersion(toml)).toBe('1.2.3');
    expect(cargoPackageVersion('[dependencies]\nversion = "9.9.9"\n[package]\nname = "x"\n[lib]\n')).toBeUndefined();
  });
});

const conf = () => json(CONF);
const UPDATER_ENDPOINT = 'https://github.com/mdalfianahmad/askfeedback/releases/latest/download/latest.json';

describe('US-080-AC2 macOS bundle', () => {
  it('US-080-AC2: bundle.macOS sets minimumSystemVersion "12.0" and signingIdentity "-" (ad-hoc)', () => {
    const mac = conf().bundle?.macOS;
    expect(mac?.minimumSystemVersion).toBe('12.0');
    expect(mac?.signingIdentity).toBe('-');
  });
});

describe('US-081-AC1 Windows bundle', () => {
  it('US-081-AC1: NSIS installs per user (installMode "currentUser") with the WebView2 bootstrapper embedded', () => {
    const win = conf().bundle?.windows;
    expect(win?.nsis?.installMode).toBe('currentUser');
    expect(win?.webviewInstallMode).toEqual({ type: 'embedBootstrapper' });
  });

  it('US-081-AC1: no per-machine Windows installer is configured (no WiX/MSI settings, NSIS not "perMachine" or "both")', () => {
    const win = conf().bundle?.windows ?? {};
    expect(win.wix).toBeUndefined();
    expect(['perMachine', 'both']).not.toContain(win.nsis?.installMode);
  });
});

describe('US-082-AC1 updater plugin configuration', () => {
  it('US-082-AC1: the updater checks the latest.json of the latest GitHub release, over https only', () => {
    const up = conf().plugins?.updater;
    expect(up?.endpoints).toEqual([UPDATER_ENDPOINT]);
    expect(up?.dangerousInsecureTransportProtocol ?? false).toBe(false);
  });

  it('US-082-AC1: the app carries the public key from keys/updater.pub, byte for byte', () => {
    const pub = read(join(repo, 'keys/updater.pub')).trim();
    expect(pub.length).toBeGreaterThan(40);
    expect(conf().plugins?.updater?.pubkey).toBe(pub);
  });

  it('US-082-AC1: the bundle makes signed updater artifacts and Windows installs updates in passive mode', () => {
    expect(conf().bundle?.createUpdaterArtifacts).toBe(true);
    expect(conf().plugins?.updater?.windows?.installMode).toBe('passive');
  });

  it('US-082-AC1: the Rust updater plugin is a dependency and is registered at startup', () => {
    expect(read(CARGO)).toMatch(/^tauri-plugin-updater\s*=\s*"2(\.\d+)*"/m);
    expect(read(join(DESKTOP, 'src-tauri/src/lib.rs'))).toMatch(/\.plugin\(tauri_plugin_updater::Builder::new\(\)\.build\(\)\)/);
  });

  it('US-082-AC1: only the main window may use the updater, and only to check and to download-and-install', () => {
    const caps = ['default.json', 'qr.json', 'updater.json'].map((f) => ({ f, c: json(join(DESKTOP, 'src-tauri/capabilities', f)) }));
    const granting = caps.filter(({ c }) => (c.permissions as unknown[]).some((p) => String(typeof p === 'string' ? p : (p as { identifier: string }).identifier).startsWith('updater:')));
    expect(granting.map((g) => g.f)).toEqual(['updater.json']);
    const updater = granting[0]!.c;
    expect(updater.windows).toEqual(['main']);
    expect(updater.permissions).toEqual(['updater:allow-check', 'updater:allow-download-and-install']);
  });
});

describe('US-087-AC1 no autostart', () => {
  const RUST_SRC = join(DESKTOP, 'src-tauri/src');
  const banned = /autostart|auto[-_]launch|LaunchAgents|SMAppService|login[-_ ]?item|CurrentVersion\\\\Run/i;

  it('US-087-AC1: no autostart plugin or login-item crate in Cargo.toml, package.json files, tauri.conf.json or capabilities', () => {
    const files = [
      CARGO,
      join(repo, 'package.json'),
      join(DESKTOP, 'package.json'),
      CONF,
      ...['default.json', 'qr.json', 'updater.json'].map((f) => join(DESKTOP, 'src-tauri/capabilities', f)),
    ];
    for (const f of files) expect(read(f), f).not.toMatch(banned);
  });

  it('US-087-AC1: the Rust sources register no login item', async () => {
    const { readdirSync } = await import('node:fs');
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.rs') ? [join(d, e.name)] : []));
    const rs = walk(RUST_SRC);
    expect(rs.length).toBeGreaterThan(3);
    for (const f of rs) expect(read(f), f).not.toMatch(banned);
  });

  it('US-087-AC1: the check would catch the autostart plugin (rule self-test)', () => {
    expect('tauri-plugin-autostart = "2"').toMatch(banned);
    expect('"@tauri-apps/plugin-autostart": "2.0.0"').toMatch(banned);
    expect('"autostart:allow-enable"').toMatch(banned);
    expect('SMAppService.mainApp.register()').toMatch(banned);
  });
});

describe('S9 carried item: HTML5 drag on Windows', () => {
  it('the main window turns Tauri file drag-and-drop off so WebView2 delivers HTML5 drag events (card reorder)', () => {
    const main = (conf().app.windows as Array<{ label: string; dragDropEnabled?: boolean }>).find((w) => w.label === 'main');
    expect(main?.dragDropEnabled).toBe(false);
  });
});

describe('Target-environment contract for the updater (TESTING.md section 5)', () => {
  it('US-082-AC1: the updater needs no webview API: no JS plugin package, the UI reaches it only through invoke, and the CSP does not open GitHub', () => {
    for (const p of [join(repo, 'package.json'), join(DESKTOP, 'package.json')]) {
      const pkg = json(p);
      expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }), p).not.toContain('@tauri-apps/plugin-updater');
    }
    const native = read(join(DESKTOP, 'src/update/native.ts'));
    expect(native).toMatch(/invoke<[^>]*>\('plugin:updater\|check'/);
    expect(native).toMatch(/invoke<void>\('plugin:updater\|download_and_install'/);
    expect(native).not.toMatch(/\bfetch\(|XMLHttpRequest|crypto\.subtle/);
    // Downloads and signature checks happen in Rust, so connect-src keeps only IPC and the relay.
    expect(conf().app.security.csp['connect-src']).not.toMatch(/github/);
  });
});
