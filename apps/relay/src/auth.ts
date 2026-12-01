// Area A key auth: requireKey (SHA-256 lookup) and the SC-13 failed-key lockout.
import { normaliseKey } from '@askfeedback/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { clockFrom } from './clock.ts';
import { addressHash, sha256Hex } from './crypto.ts';
import type { AppEnv } from './env.ts';
import { testHooks } from './env.ts';
import { MESSAGES, fail } from './errors.ts';
import { peekRateLimit, rateLimit } from './rate-limit.ts';

/** SC-13: failed key attempts per address hash. */
export const FAILED_KEY_LIMIT = 10;
export const FAILED_KEY_PERIOD_MS = 10 * 60 * 1000;

const counterKey = (addrHash: string) => `key:${addrHash}`;

/** Byte-identical for every unknown or malformed key (US-005-AC2, AC3). */
export const keyInvalid = (c: Context) => fail(c, 401, 'KEY_INVALID', MESSAGES.KEY_INVALID);

function keyRateLimited(c: Context, retryAfter: number): Response {
  c.header('Retry-After', String(retryAfter));
  return fail(c, 429, 'KEY_RATE_LIMITED', MESSAGES.KEY_RATE_LIMITED, { retryAfter });
}

export interface KeyGate {
  /** A 429 response when this address is locked out, else null. Counts nothing. */
  lockout(): Promise<Response | null>;
  /** Count one failed key attempt for this address. */
  recordFailure(): Promise<void>;
}

export async function keyGate(c: Context<AppEnv>): Promise<KeyGate> {
  const now = clockFrom(c.env).now();
  const key = counterKey(await addressHash(c.env, c.req.raw, now));
  return {
    async lockout() {
      const state = await peekRateLimit(c.env.DB, key, FAILED_KEY_LIMIT, FAILED_KEY_PERIOD_MS, now);
      return state.allowed ? null : keyRateLimited(c, state.retryAfter);
    },
    async recordFailure() {
      await rateLimit(c.env.DB, key, FAILED_KEY_LIMIT, FAILED_KEY_PERIOD_MS, now);
    },
  };
}

/** The bearer token normalised per SC-2, or null when the header is malformed. */
function bearerKey(header: string): string | null {
  const m = /^Bearer (\S+)$/.exec(header);
  return m ? normaliseKey(m[1]!) : null;
}

/**
 * Host-route guard. A missing header is not a key attempt; a malformed or unknown key is one and
 * is counted. While an address is locked out every request from it gets 429, correct key or not.
 */
export const requireKey: MiddlewareHandler<AppEnv> = async (c, next) => {
  const gate = await keyGate(c);
  const locked = await gate.lockout();
  if (locked) return locked;

  const header = c.req.header('Authorization');
  if (header === undefined) return keyInvalid(c);

  const key = bearerKey(header);
  const hash = key === null ? null : await sha256Hex(key);
  const match = hash === null ? null : await c.env.DB.prepare('SELECT 1 AS ok FROM workspace WHERE id = 1 AND key_hash = ?').bind(hash).first();
  if (hash === null || match === null) {
    await gate.recordFailure();
    return keyInvalid(c);
  }
  c.set('keyHash', hash);
  await testHooks(c.env).afterKeyCheck?.();
  await next();
};
