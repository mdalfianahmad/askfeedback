// Autosave for the event builder (US-045): the draft is sent once, 600 ms after the last edit.
import { ApiError } from '../api/client.ts';

export const SAVE_DEBOUNCE_MS = 600;

export type SaveStatus = 'idle' | 'pending' | 'invalid' | 'saving' | 'saved' | 'failed' | 'stale' | 'locked';

export interface AutosaveView<T> {
  status: SaveStatus;
  /** The form version the next PUT carries. */
  version: number;
  /** FORM_STALE: the form the server holds now. */
  latest: unknown;
  /** The draft the screen holds. */
  draft: T;
}

export interface AutosaveOptions<T> {
  initial: T;
  version: number;
  /** One PUT. Resolves with the new version. */
  send(draft: T, version: number): Promise<number>;
  /** False while the draft cannot be saved yet (an empty title): nothing is sent. */
  sendable(draft: T): boolean;
}

export class Autosaver<T> {
  private view: AutosaveView<T>;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();

  constructor(private readonly opts: AutosaveOptions<T>) {
    this.view = { status: 'idle', version: opts.version, latest: null, draft: opts.initial };
  }

  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  readonly get = (): AutosaveView<T> => this.view;

  private set(patch: Partial<AutosaveView<T>>): void {
    this.view = { ...this.view, ...patch };
    for (const l of [...this.listeners]) l();
  }

  edit(next: T): void {
    this.set({ draft: next, status: this.opts.sendable(next) ? 'pending' : 'invalid' });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.fire(), SAVE_DEBOUNCE_MS);
  }

  private async fire(): Promise<void> {
    const sent = this.view.draft;
    if (!this.opts.sendable(sent)) return;
    this.set({ status: 'saving' });
    try {
      const version = await this.opts.send(sent, this.view.version);
      this.set({ version, status: this.view.draft === sent ? 'saved' : 'pending' });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FORM_STALE') this.set({ status: 'stale', latest: err.detail });
      else if (err instanceof ApiError && err.code === 'SESSION_OPEN') this.set({ status: 'locked' });
      else this.set({ status: 'failed' });
    }
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.listeners.clear();
  }
}
