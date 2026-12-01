// Loads the event's form once, then hands the screen an Autosaver that owns the draft and the version.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useSession } from '../session/Session.tsx';
import { Autosaver, type AutosaveView } from './autosave.ts';
import { asForm, getEventForm, putForm } from './formApi.ts';
import { toBody, titleMissing, toDraft, type Draft } from './formModel.ts';

export interface FormDraft {
  loaded: boolean;
  /** The load failed: the screen shows this and nothing else. */
  loadError: string | null;
  view: AutosaveView<Draft> | null;
  edit(fn: (d: Draft) => Draft): void;
  /** True while something is not on the server. */
  unsaved: boolean;
  /** Saves what is pending; true when the server holds the draft. */
  flush(): Promise<boolean>;
  /** FORM_STALE: take the server's form (from the answer, or read it again). */
  loadLatest(): Promise<void>;
}

export function useFormDraft(itemId: string, itemName: string | null): FormDraft {
  const { api } = useSession();
  const [saver, setSaver] = useState<Autosaver<Draft> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The form is read once per visit; the item name only fills an empty title, so it is not a dependency.
  const nameRef = useMemo(() => ({ current: itemName }), []);
  nameRef.current = itemName;

  useEffect(() => {
    let live = true;
    const ctl = new AbortController();
    setSaver(null);
    setLoadError(null);
    getEventForm(api, itemId, ctl.signal).then(
      (form) => {
        if (!live) return;
        setSaver(
          new Autosaver<Draft>({
            initial: toDraft(form, nameRef.current ?? ''),
            version: form.version,
            sendable: (d) => !titleMissing(d),
            send: (d, version) => putForm(api, itemId, toBody(d, version)),
          }),
        );
      },
      (err: unknown) => live && setLoadError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      live = false;
      ctl.abort();
    };
  }, [api, itemId, nameRef]);

  useEffect(() => () => saver?.dispose(), [saver]);

  const view = useSyncExternalStore(
    saver?.subscribe ?? (() => () => {}),
    saver?.get ?? (() => null),
  );
  return {
    loaded: saver !== null,
    loadError,
    view,
    unsaved: saver?.unsaved ?? false,
    flush: async () => (saver ? saver.flush() : true),
    async loadLatest() {
      if (!saver) return;
      const form = asForm(saver.get().latest) ?? (await getEventForm(api, itemId));
      saver.reset(toDraft(form, nameRef.current ?? ''), form.version);
    },
    edit(fn) {
      if (!saver) return;
      const current = saver.get().draft;
      const next = fn(current);
      if (next !== current) saver.edit(next);
    },
  };
}
