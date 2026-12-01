// SC-15 ids: `<prefix>_<20 lowercase base-32 characters>`.
import { CODE_ALPHABET } from '@askfeedback/shared';

export type IdPrefix = 'it' | 'st' | 'fq' | 'jb';

const ID_ALPHABET = CODE_ALPHABET.toLowerCase();
const ID_BODY_LENGTH = 20;

export function newId(prefix: IdPrefix): string {
  const bytes = new Uint8Array(ID_BODY_LENGTH);
  crypto.getRandomValues(bytes);
  let body = '';
  // 256 is a multiple of 32, so the low five bits are uniform.
  for (const b of bytes) body += ID_ALPHABET.charAt(b & 31);
  return `${prefix}_${body}`;
}
