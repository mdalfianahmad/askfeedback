// US-008-AC4/AC5: the rotation protocol. Pending entry first; on a lost response, verify with the pending key.
import { generateKey } from '@askfeedback/shared';
import { ApiError, NetworkError, type Api } from '../api/client.ts';
import { keyPendingDelete, keyPendingGet, keyPendingSet, keySet } from '../native/credentials.ts';

export type RotateOutcome =
  | { kind: 'rotated'; newKey: string }
  | { kind: 'not_changed' }
  /** No answer to the rotate nor the verify: the pending entry stays for the next launch. */
  | { kind: 'unknown'; error: NetworkError }
  /** 401 on the rotate itself: the global handler has taken over. */
  | { kind: 'unauthorized' };

async function commit(newKey: string): Promise<void> {
  await keySet(newKey);
  await keyPendingDelete();
}

export async function rotateKey(api: Api, generate: () => string = generateKey): Promise<RotateOutcome> {
  const newKey = generate();
  await keyPendingSet(newKey);
  try {
    await api.rotateKey(newKey);
  } catch (err) {
    if (err instanceof ApiError) {
      await keyPendingDelete();
      return err.status === 401 ? { kind: 'unauthorized' } : { kind: 'not_changed' };
    }
    if (!(err instanceof NetworkError)) {
      await keyPendingDelete();
      throw err;
    }
    // The request may or may not have reached the relay: ask with the pending key.
    const settled = await settlePending(api, newKey);
    if (settled === 'committed') return { kind: 'rotated', newKey };
    if (settled === 'discarded') return { kind: 'not_changed' };
    return { kind: 'unknown', error: err };
  }
  await commit(newKey);
  return { kind: 'rotated', newKey };
}

/** Verify a pending key: 200 commits it, 401 discards it, anything else leaves it for later. */
export async function settlePending(api: Api, pending: string): Promise<'committed' | 'discarded' | 'unsettled'> {
  try {
    await api.verifyKey(pending);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      await keyPendingDelete();
      return 'discarded';
    }
    return 'unsettled';
  }
  await commit(pending);
  return 'committed';
}

/** At launch: settle a rotation whose outcome was never learned. Returns the key to use. */
export async function settlePendingAtLaunch(api: Api, current: string | null): Promise<string | null> {
  let pending: string | null;
  try {
    pending = await keyPendingGet();
  } catch {
    return current;
  }
  if (!pending) return current;
  const r = await settlePending(api, pending);
  return r === 'committed' ? pending : current;
}
