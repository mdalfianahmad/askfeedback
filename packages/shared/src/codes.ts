// SC-1 item codes and SC-2 workspace keys.

export const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const ITEM_CODE_LENGTH = 6;
export const KEY_LENGTH = 16;

const ALPHABET_SET = new Set(CODE_ALPHABET);
const KEY_MAP: Record<string, string> = { O: '0', I: '1', L: '1' };

function randomString(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  // 256 is a multiple of 32, so the low five bits are uniform.
  for (const b of bytes) out += CODE_ALPHABET.charAt(b & 31);
  return out;
}

export function generateItemCode(): string {
  return randomString(ITEM_CODE_LENGTH);
}

/** A new workspace key, already normalised (16 characters). */
export function generateKey(): string {
  return randomString(KEY_LENGTH);
}

export function isValidItemCode(code: string): boolean {
  return code.length === ITEM_CODE_LENGTH && [...code].every((c) => ALPHABET_SET.has(c));
}

/** SC-2: returns the 16-character normalised key, or null when invalid. */
export function normaliseKey(input: string): string | null {
  let out = '';
  for (const raw of input.toUpperCase()) {
    if (raw === ' ' || raw === '-') continue;
    const c = KEY_MAP[raw] ?? raw;
    if (!ALPHABET_SET.has(c)) return null;
    out += c;
  }
  return out.length === KEY_LENGTH ? out : null;
}

export function isValidKey(input: string): boolean {
  return normaliseKey(input) !== null;
}

/** SC-2 display: groups of four joined by `-`. Throws on an invalid key. */
export function formatKey(input: string): string {
  const key = normaliseKey(input);
  if (key === null) throw new RangeError('invalid key');
  return key.match(/.{4}/g)!.join('-');
}

export type ItemKind = 'class' | 'event';

/** SC-1 paths `/c/<code>` and `/f/<code>`; lowercase input is uppercased. */
export function parseItemPath(pathname: string): { kind: ItemKind; code: string } | null {
  const m = /^\/([cf])\/([^/]+)\/?$/.exec(pathname);
  if (!m) return null;
  const code = m[2]!.toUpperCase();
  if (!isValidItemCode(code)) return null;
  return { kind: m[1] === 'c' ? 'class' : 'event', code };
}

export interface KeyFieldValue {
  /** What the field shows: normalised characters in groups of four. */
  display: string;
  /** The characters so far, normalised (at most 16). */
  normalised: string;
  /** True when a character outside the alphabet was dropped. */
  rejected: boolean;
  /** True at exactly 16 characters. */
  complete: boolean;
}

/** US-003: the key field's value after any edit (typing or pasting). */
export function keyFieldInput(raw: string): KeyFieldValue {
  let normalised = '';
  let rejected = false;
  for (const ch of raw.toUpperCase()) {
    if (ch === ' ' || ch === '-') continue;
    const c = KEY_MAP[ch] ?? ch;
    if (!ALPHABET_SET.has(c)) {
      rejected = true;
      continue;
    }
    if (normalised.length < KEY_LENGTH) normalised += c;
  }
  const display = (normalised.match(/.{1,4}/g) ?? []).join('-');
  return { display, normalised, rejected, complete: normalised.length === KEY_LENGTH };
}

/** US-007-AC2: `••••-••••-••••-8HNB`. Throws on an invalid key. */
export function maskKey(input: string): string {
  const shown = formatKey(input);
  return `••••-••••-••••-${shown.slice(-4)}`;
}

/** US-004: any key-shaped run (plain, dashed or spaced, any case) becomes `[key]` in text shown or logged. */
// Key-shaped text (US-004): a token is a maximal run of key characters (the alphabet plus O, I, L; any
// case; only U is never part of a key) and dashes. A token holding 16 or more key characters is redacted
// whole, so a key glued to neighbouring letters is caught. A spaced key (`K7QM 4TX9 WR2D 8HNB`) is a run of
// at least four space-separated tokens whose inner tokens have exactly 4 characters (the first and last
// at least 4); it is redacted whole. Over-redacting a neighbouring word is safer than leaking a key.
// The same rule is implemented in apps/desktop/src-tauri/src/redact.rs.
const KEY_TOKEN = /[0-9A-TV-Z-]+/gi;
const KEY_CHARS = /[0-9A-TV-Z]/gi;

function keyCharCount(token: string): number {
  return token.match(KEY_CHARS)?.length ?? 0;
}

export function redactKeys(text: string): string {
  const tokens = Array.from(text.matchAll(KEY_TOKEN), (m) => ({ start: m.index, end: m.index + m[0].length, text: m[0] }));
  const ranges: Array<[number, number]> = [];
  const marked = tokens.map((t) => keyCharCount(t.text) >= 16);
  tokens.forEach((t, i) => marked[i] && ranges.push([t.start, t.end]));
  const spaced = (i: number) => !marked[i] && !tokens[i]!.text.includes('-') && tokens[i]!.text.length >= 4;
  for (let s = 0; s < tokens.length; s++) {
    if (!spaced(s)) continue;
    let j = s;
    while (
      (j === s || tokens[j]!.text.length === 4) &&
      j + 1 < tokens.length &&
      tokens[j + 1]!.start === tokens[j]!.end + 1 &&
      text[tokens[j]!.end] === ' ' &&
      spaced(j + 1)
    ) {
      j += 1;
    }
    if (j - s + 1 >= 4) {
      ranges.push([tokens[s]!.start, tokens[j]!.end]);
      s = j;
    }
  }
  ranges.sort((x, y) => x[0] - y[0]);
  let out = '';
  let at = 0;
  for (const [from, to] of ranges) {
    out += `${text.slice(at, from)}[key]`;
    at = to;
  }
  return out + text.slice(at);
}

/** SC-1: the address printed in a QR code, `<publicBaseUrl>/c/<code>` or `/f/<code>`. */
export function itemUrl(base: string, kind: ItemKind, code: string): string {
  return `${base.replace(/\/+$/, '')}/${kind === 'class' ? 'c' : 'f'}/${code}`;
}
