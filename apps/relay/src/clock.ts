// TESTING.md section 4: the relay reads time only through a Clock taken from its environment.
import type { Env } from './env.ts';
import { testHooks } from './env.ts';

export interface Clock {
  now(): number;
}

/** The only place relay code reads the wall clock. */
export const realClock: Clock = { now: () => Date.now() };

export function clockFrom(env: Env): Clock {
  return testHooks(env).clock ?? realClock;
}
