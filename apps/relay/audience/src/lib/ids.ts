import { readItem, writeItem } from './storage.ts';

const HEX32 = /^[0-9a-f]{32}$/;
const DEVICE_KEY = 'af.device';

/** 32 lowercase hex characters from crypto.getRandomValues (SC-9 submissionId, SC-13 device ID). */
export function randomHex32(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += (b < 16 ? '0' : '') + b.toString(16);
  return out;
}

let memoryDevice: string | null = null;

/** SC-13: random 32-hex value kept in localStorage; sent as X-Device-Id. */
export function deviceId(): string {
  const stored = readItem('localStorage', DEVICE_KEY);
  if (stored !== null && HEX32.test(stored)) return stored;
  const id = memoryDevice ?? randomHex32();
  memoryDevice = id;
  writeItem('localStorage', DEVICE_KEY, id);
  return id;
}
