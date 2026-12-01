// STUB (replaced in the feat commit): the live feed of a class screen.
export interface ClassLiveOptions {
  paused?: boolean;
}

export function useClassLive(_itemId: string, _opts: ClassLiveOptions = {}) {
  return { questions: [] as Array<{ id: string; seq: number; text: string; receivedAt: number }>, count: 0, reset() {} };
}
