// SHA-256 helpers: SC-2 key hashes and SC-13 address hashes.
import type { Env } from './env.ts';

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** `YYYY-MM-DD` of a UTC instant. Part of the rate-limit hash input, never displayed. */
export function utcDay(utcMs: number): string {
  return new Date(utcMs).toISOString().slice(0, 10);
}

/** SC-13: sha256(RATE_SALT + utcDate + clientAddress). The raw address is never stored. */
export async function addressHash(env: Env, request: Request, now: number): Promise<string> {
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  return sha256Hex(`${env.RATE_SALT ?? ''}${utcDay(now)}${address}`);
}
