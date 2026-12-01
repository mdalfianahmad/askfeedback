// Daily purge (US-089) and the weekly token keep-alive (US-090).
import type { Env } from '../env.ts';

const TODO = (): never => {
  throw new Error('not implemented');
};

export function purgeSubmissions(_env: Env, _now: number): Promise<void> {
  return TODO();
}

export function keepTokenAlive(_env: Env, _now: number): Promise<void> {
  return TODO();
}
