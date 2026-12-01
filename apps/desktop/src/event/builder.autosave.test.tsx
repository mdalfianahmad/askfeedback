import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { errorBody, teardownHarness, type FetchReply } from '../test/harness.tsx';
import { advance, card, deferred, formState, openEventCard, puts, select, tq, type } from './builder-test-utils.ts';

afterEach(teardownHarness);

const title = () => screen.getByRole('textbox', { name: 'Form title' }) as HTMLInputElement;
const qtext = () => screen.getByRole('textbox', { name: 'Question text' }) as HTMLInputElement;
type Put = { title: string; version: number; questions: Array<{ text: string }> };
const bodies = (h: Parameters<typeof puts>[0]) => puts(h).map((r) => r.body as Put);
/** The first PUT is held until `release`; later ones are answered by the relay. */
function holdFirst(fs: ReturnType<typeof formState>) {
  const gate = deferred<FetchReply>();
  let held = false;
  fs.holdPut = () => {
    if (held) return undefined;
    held = true;
    return gate.promise;
  };
  return gate;
}
const fail500: FetchReply = { status: 500, body: errorBody('INTERNAL', 'Something went wrong.') };

describe('US-045 autosave', () => {
  it('US-045-AC1: a change saves 600 ms after the last edit; the header reads Saving…, then All changes saved', async () => {
    const fs = formState();
    const gate = holdFirst(fs);
    const { h } = await openEventCard(fs);
    expect(screen.getByText('Changes save as you type')).toBeTruthy();
    type(title(), 'Dinner feedback');
    await advance(500); // the fake clock also follows real time a little, so the edges are tested with a margin
    expect(puts(h)).toHaveLength(0);
    expect(screen.queryByText('Saving…')).toBeNull();
    await advance(150);
    expect(puts(h)).toHaveLength(1);
    expect(screen.getByText('Saving…')).toBeTruthy();
    fs.form = { ...fs.form, version: 2 };
    await advance(0);
    gate.resolve({ status: 200, body: { version: 2 } });
    expect(await screen.findByText('All changes saved')).toBeTruthy();
    expect(screen.queryByText('Saving…')).toBeNull();
  });

  it('US-045-AC1: a failed save reads "Not saved yet. Retrying…"', async () => {
    const fs = formState();
    fs.holdPut = () => fail500;
    await openEventCard(fs);
    type(title(), 'Dinner feedback');
    await advance(600);
    expect(screen.getByText('Not saved yet. Retrying…')).toBeTruthy();
    expect(screen.queryByText('All changes saved')).toBeNull();
  });

  it('US-045-AC2: "Ho" then "How" within 600 ms sends one PUT with "How"; no request carries "Ho"', async () => {
    const { h } = await openEventCard(formState());
    select(1);
    type(qtext(), 'Ho');
    await advance(300);
    type(qtext(), 'How');
    await advance(500);
    expect(puts(h)).toHaveLength(0);
    await advance(150);
    expect(puts(h)).toHaveLength(1);
    expect(bodies(h)[0]!.questions[0]!.text).toBe('How');
    await advance(5000);
    expect(puts(h)).toHaveLength(1);
    expect(JSON.stringify(bodies(h))).not.toContain('"Ho"');
  });

  it('US-045-AC2: a run of keystrokes 200 ms apart is one PUT with the final text', async () => {
    const { h } = await openEventCard(formState());
    select(1);
    for (const t of ['H', 'Ho', 'How', 'How ', 'How d', 'How do']) {
      type(qtext(), t);
      await advance(200);
    }
    expect(puts(h)).toHaveLength(0);
    await advance(400);
    expect(puts(h)).toHaveLength(1);
    expect(bodies(h)[0]!.questions[0]!.text).toBe('How do');
  });

  it('US-045-AC4: on FORM_STALE the builder says so, editing is disabled, and Load latest shows the server form', async () => {
    const fs = formState();
    const { h } = await openEventCard(fs);
    // Another computer saved meanwhile.
    fs.form = { ...fs.form, version: 7, title: 'Edited elsewhere', questions: [tq(1, { text: 'Server question' })] };
    type(title(), 'My change');
    await advance(600);
    expect(screen.getByText("These questions were changed on another computer. Your last change wasn't saved.")).toBeTruthy();
    expect(title().disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Add question' }) as HTMLButtonElement).disabled).toBe(true);
    await advance(30_000);
    expect(puts(h)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Load latest' }));
    expect(screen.queryByText(/were changed on another computer/)).toBeNull();
    expect(title().disabled).toBe(false);
    expect(title().value).toBe('Edited elsewhere');
    expect(card(1).textContent).toContain('1. Server question');
    // Editing works again and saves against the server's version.
    type(title(), 'Merged');
    await advance(600);
    expect(puts(h)).toHaveLength(2);
    expect(bodies(h)[1]).toMatchObject({ title: 'Merged', version: 7 });
    expect(await screen.findByText('All changes saved')).toBeTruthy();
  });

  it('US-045-AC5: at most one PUT is in flight; an edit made during it is sent afterwards with the new version', async () => {
    const fs = formState();
    const gate = holdFirst(fs);
    const { h } = await openEventCard(fs);
    type(title(), 'First');
    await advance(600);
    expect(puts(h)).toHaveLength(1);
    type(title(), 'Second');
    await advance(5000);
    expect(puts(h)).toHaveLength(1);
    fs.form = { ...fs.form, version: 2 };
    gate.resolve({ status: 200, body: { version: 2 } });
    await advance(0);
    await advance(600);
    expect(puts(h)).toHaveLength(2);
    expect(bodies(h)[1]).toMatchObject({ title: 'Second', version: 2 });
    expect(await screen.findByText('All changes saved')).toBeTruthy();
  });

  it('US-045-AC3: after a save the next PUT carries the version the relay returned (1, then 2, then 3)', async () => {
    const fs = formState();
    const { h } = await openEventCard(fs);
    for (const t of ['One', 'Two', 'Three']) {
      type(title(), t);
      await advance(900);
      expect(await screen.findByText('All changes saved')).toBeTruthy();
    }
    expect(bodies(h).map((b) => [b.title, b.version])).toEqual([
      ['One', 1],
      ['Two', 2],
      ['Three', 3],
    ]);
    expect(fs.form.version).toBe(4);
  });

  it('US-045-AC5: keystrokes made while a PUT is in flight are sent as one value after 600 ms of quiet, never as a partial value', async () => {
    const fs = formState();
    const gate = holdFirst(fs);
    const { h } = await openEventCard(fs);
    select(1);
    type(qtext(), 'Start');
    await advance(600);
    type(qtext(), 'a');
    await advance(300);
    type(qtext(), 'ab');
    await advance(100);
    fs.form = { ...fs.form, version: 2 };
    gate.resolve({ status: 200, body: { version: 2 } });
    await advance(0);
    expect(puts(h)).toHaveLength(1);
    await advance(400);
    expect(puts(h)).toHaveLength(1);
    await advance(200);
    expect(puts(h)).toHaveLength(2);
    expect(bodies(h).map((b) => b.questions[0]!.text)).toEqual(['Start', 'ab']);
  });

  it('US-045-AC6: after a failed save it retries after 2, 4, 8, 15 and 15 seconds, and a success brings back "All changes saved"', async () => {
    const fs = formState();
    fs.holdPut = () => fail500;
    const { h } = await openEventCard(fs);
    type(title(), 'Dinner feedback');
    await advance(600);
    expect(puts(h)).toHaveLength(1);
    let n = 1;
    let over = 0; // how far past the due time the last step went
    for (const wait of [2000, 4000, 8000, 15_000, 15_000]) {
      await advance(wait - 300 - over);
      expect(puts(h), `before ${wait}`).toHaveLength(n);
      await advance(350);
      over = 50;
      n += 1;
      expect(puts(h), `at ${wait}`).toHaveLength(n);
    }
    expect(screen.getByText('Not saved yet. Retrying…')).toBeTruthy();
    fs.holdPut = undefined;
    await advance(15_000);
    expect(await screen.findByText('All changes saved')).toBeTruthy();
    expect(bodies(h).at(-1)).toMatchObject({ title: 'Dinner feedback', version: 1 });
  });

  it('US-045-AC6: editing continues while retrying; the retry carries the latest text and waits for 600 ms of quiet', async () => {
    const fs = formState();
    fs.holdPut = () => fail500;
    const { h } = await openEventCard(fs);
    type(title(), 'One');
    await advance(600);
    expect(title().disabled).toBe(false);
    await advance(1500);
    type(title(), 'Tw');
    await advance(300);
    type(title(), 'Two');
    fs.holdPut = undefined;
    await advance(200); // t = 2000 since the failure: the retry is due, but the last keystroke was 200 ms ago
    expect(puts(h)).toHaveLength(1);
    await advance(400);
    expect(puts(h)).toHaveLength(2);
    expect(JSON.stringify(bodies(h))).not.toContain('"Tw"');
    expect(bodies(h)[1]!.title).toBe('Two');
  });

  it('US-045-AC6: leaving with unsaved changes asks "Changes not saved yet. Leave anyway?"; Cancel stays, Leave goes Home', async () => {
    const fs = formState();
    fs.holdPut = () => fail500;
    await openEventCard(fs);
    type(title(), 'Unsaved');
    await advance(600);
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Changes not saved yet. Leave anyway?')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(title().value).toBe('Unsaved');
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Leave' }));
    expect(await screen.findByRole('heading', { name: /Your classes and/ })).toBeTruthy();
  });

  it('US-045-AC6: leaving with nothing unsaved goes Home without asking', async () => {
    await openEventCard(formState());
    type(title(), 'Saved title');
    await advance(600);
    expect(await screen.findByText('All changes saved')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('heading', { name: /Your classes and/ })).toBeTruthy();
  });

  it('US-045-AC6: leaving inside the 600 ms window, before the save started, also asks', async () => {
    await openEventCard(formState());
    type(title(), 'Almost');
    await advance(300);
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    expect(screen.getByText('Changes not saved yet. Leave anyway?')).toBeTruthy();
  });
});
