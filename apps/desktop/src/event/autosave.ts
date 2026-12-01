// Autosave for the event builder (US-045). The draft is sent once, 600 ms after the last edit; one PUT is in
// flight at a time; a failed save is retried with the SC-10 backoff while editing goes on; a FORM_STALE or
// SESSION_OPEN answer stops saving and never overwrites what the server holds.
import { ApiError } from '../api/client.ts';
import { BACKOFF_MS } from '../api/poller.ts';

export const SAVE_DEBOUNCE_MS = 600;

export type SaveStatus = 'idle' | 'pending' | 'invalid' | 'saving' | 'saved' | 'failed' | 'stale' | 'locked';

export interface AutosaveView<T> {
  status: SaveStatus;
  /** The form version the next PUT carries. */
  version: number;
  /** FORM_STALE: the form the server holds now (the `detail` of the answer). */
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
  private inflight: Promise<void> | null = null;
  private failures = 0;
  private lastEditAt = 0;
  private disposed = false;
  private listeners = new Set<() => void>();

  constructor(private readonly opts: AutosaveOptions<T>) {
    this.view = { status: 'idle', version: opts.version, latest: null, draft: opts.initial };
  }

  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  readonly get = (): AutosaveView<T> => this.view;

  /** True while the screen holds something the server does not (leaving asks first). */
  get unsaved(): boolean {
    // A locked form (a session started elsewhere) cannot be saved at all; the screen already said so.
    return !['idle', 'saved', 'locked'].includes(this.view.status);
  }

  private set(patch: Partial<AutosaveView<T>>): void {
    if (this.disposed) return;
    this.view = { ...this.view, ...patch };
    for (const l of [...this.listeners]) l();
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.fire(), ms);
  }

  edit(next: T): void {
    const { status } = this.view;
    // Stale or locked: editing is off until the screen loads the latest form.
    if (status === 'stale' || status === 'locked') return;
    this.lastEditAt = Date.now();
    const sendable = this.opts.sendable(next);
    if (status === 'failed' && sendable) {
      // A retry is already waiting on its backoff; it will send whatever is latest, after a quiet period.
      this.set({ draft: next });
      return;
    }
    this.set({ draft: next, status: sendable ? 'pending' : 'invalid' });
    if (!this.inflight) this.schedule(SAVE_DEBOUNCE_MS);
  }

  /** Sends the latest draft once nothing was typed for 600 ms and no PUT is running. */
  private async fire(): Promise<void> {
    this.timer = undefined;
    const { status } = this.view;
    if (this.disposed || this.inflight || status === 'stale' || status === 'locked' || status === 'saved' || status === 'idle') return;
    const quietIn = this.lastEditAt + SAVE_DEBOUNCE_MS - Date.now();
    if (quietIn > 0) return this.schedule(quietIn);
    if (!this.opts.sendable(this.view.draft)) return;
    await this.send();
  }

  private send(): Promise<void> {
    const sent = this.view.draft;
    this.set({ status: 'saving' });
    this.inflight = (async () => {
      try {
        const version = await this.opts.send(sent, this.view.version);
        this.failures = 0;
        if (this.view.draft === sent) this.set({ version, status: 'saved' });
        else {
          this.set({ version, status: this.opts.sendable(this.view.draft) ? 'pending' : 'invalid' });
          this.schedule(Math.max(0, this.lastEditAt + SAVE_DEBOUNCE_MS - Date.now()));
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'FORM_STALE') this.set({ status: 'stale', latest: err.detail });
        else if (err instanceof ApiError && err.code === 'SESSION_OPEN') this.set({ status: 'locked' });
        else {
          this.failures += 1;
          this.set({ status: 'failed' });
          this.schedule(BACKOFF_MS[Math.min(this.failures, BACKOFF_MS.length) - 1]!);
        }
      } finally {
        this.inflight = null;
      }
    })();
    return this.inflight;
  }

  /** Saves what is pending now (Start collecting responses). True when the server holds the draft. */
  async flush(): Promise<boolean> {
    for (let i = 0; i < 3; i++) {
      await this.inflight;
      const { status } = this.view;
      if (status === 'idle' || status === 'saved') return true;
      if (status === 'stale' || status === 'locked' || status === 'invalid') return false;
      clearTimeout(this.timer);
      this.timer = undefined;
      await this.send();
    }
    return this.view.status === 'saved';
  }

  /** Load latest: take the server's form and start from its version. */
  reset(draft: T, version: number): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.failures = 0;
    this.set({ draft, version, status: 'saved', latest: null });
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }
}
