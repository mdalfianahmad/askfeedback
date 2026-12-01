// The keystroke rules of US-052 and US-056-AC3, shared by every text field.
import { clipToLimit, trimmedNotice } from '@askfeedback/shared';
import { useRef, useState } from 'react';
import type { ChangeEvent, CompositionEvent } from 'react';

type Field = HTMLTextAreaElement | HTMLInputElement;

/**
 * Controlled text with a code-point limit.
 * - A single character typed at the limit has no effect.
 * - Anything longer (a paste) keeps the first `max` code points and shows "Trimmed to N characters."
 * - During IME composition nothing is cut; the limit applies at composition end (US-052-AC4).
 */
export function useLimited(value: string, setValue: (next: string) => void, max: number) {
  const composing = useRef(false);
  const [notice, setNotice] = useState<string | null>(null);

  const apply = (raw: string, atCompositionEnd = false) => {
    const clip = clipToLimit(raw, max);
    if (!clip.trimmed) {
      setValue(raw);
      setNotice(null);
      return;
    }
    const added = [...raw].length - [...value].length;
    if (added <= 1 && !atCompositionEnd) return; // one more character at the limit: ignored
    setValue(clip.text);
    setNotice(trimmedNotice(max));
  };

  return {
    notice,
    length: clipToLimit(value, max).length,
    handlers: {
      onChange: (e: ChangeEvent<Field>) => {
        if (composing.current) {
          setValue(e.target.value);
          return;
        }
        apply(e.target.value);
      },
      onCompositionStart: () => {
        composing.current = true;
      },
      onCompositionEnd: (e: CompositionEvent<Field>) => {
        composing.current = false;
        apply(e.currentTarget.value, true);
      },
    },
  };
}
