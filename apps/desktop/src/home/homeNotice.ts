// A one-shot message for Home (US-018-AC4: "That class or event was deleted on another computer.").
let pending: string | null = null;

export const homeNotice = {
  set(message: string): void {
    pending = message;
  },
  take(): string | null {
    const m = pending;
    pending = null;
    return m;
  },
};

export const DELETED_ELSEWHERE = 'That class or event was deleted on another computer.';
