// Copy to the clipboard; the label reads "Copied" for 2 seconds (US-001-AC4, US-007-AC4).
import { useCallback, useEffect, useRef, useState } from 'react';
import { copyText } from '../native/clipboard.ts';

export const COPIED_MS = 2000;

export function useCopied(): { copied: boolean; copy: (text: string) => Promise<void> } {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async (text: string) => {
    await copyText(text);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }, []);
  return { copied, copy };
}
