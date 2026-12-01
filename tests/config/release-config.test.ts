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
