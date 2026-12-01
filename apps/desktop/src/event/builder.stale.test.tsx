import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { teardownHarness } from '../test/harness.tsx';
import { advance, card, cards, formState, openEventCard, puts, select, tq, type } from './builder-test-utils.ts';

afterEach(teardownHarness);

const title = () => screen.getByRole('textbox', { name: 'Form title' }) as HTMLInputElement;

/** The 2nd card selected (a multiple choice with options), then another computer saves, then our edit is refused. */
async function openStale() {
  const fs = formState();
  const r = await openEventCard(fs);
  select(2);
  fs.form = { ...fs.form, version: 9, questions: [tq(1, { text: 'Server question' })] };
  type(title(), 'My change');
  await advance(700);
  await screen.findByText("These questions were changed on another computer. Your last change wasn't saved.");
  return { ...r, fs };
}

describe('US-045-AC4 stale form: nothing on the screen can change the draft', () => {
  it('US-045-AC4: every control of the selected card is disabled while the form is stale', async () => {
    await openStale();
    const c = card(2);
    const controls = [
      ...within(c).getAllByRole('button', { name: /^(Short answer|Paragraph|Multiple choice|Checkboxes)$/ }),
      within(c).getByRole('switch', { name: /Required/ }),
      within(c).getByRole('button', { name: 'Delete' }),
      within(c).getByRole('button', { name: 'Duplicate' }),
      within(c).getByRole('button', { name: 'Move up' }),
      within(c).getByRole('button', { name: 'Move down' }),
      ...within(c).getAllByRole('button', { name: 'Remove option' }),
      within(c).getByRole('button', { name: '+ Add option' }),
      ...screen.getAllByRole('button', { name: 'Drag to reorder' }),
      screen.getByRole('button', { name: 'Add question' }),
      ...within(c).getAllByRole('textbox'),
      title(),
      screen.getByRole('textbox', { name: 'Form description' }),
    ] as Array<HTMLButtonElement | HTMLInputElement>;
    expect(controls.length).toBeGreaterThan(15);
    for (const el of controls) expect(el.disabled, el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).toBe(true);
  });

  it('US-045-AC4: Delete while stale does nothing: no question removed, no neighbour selected, no "Question deleted" message', async () => {
    await openStale();
    fireEvent.click(within(card(2)).getByRole('button', { name: 'Delete' }));
    expect(cards()).toHaveLength(5);
    expect(screen.queryByText(/Question deleted/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(within(card(2)).queryByRole('textbox', { name: 'Question text' })).not.toBeNull();
  });

  it('US-045-AC4: a drop while stale reorders nothing', async () => {
    await openStale();
    const dnd = { dataTransfer: { setData: () => {}, getData: () => '', effectAllowed: '', dropEffect: '' } };
    fireEvent.dragStart(within(card(4)).getByRole('button', { name: 'Drag to reorder' }), dnd);
    fireEvent.drop(card(1), dnd);
    expect(card(4).textContent).toContain('4. Anything we should change next time?');
  });

  it('US-045-AC4: the draft and the PUTs are unchanged after clicks on the frozen card; Load latest makes every control work again', async () => {
    const { h } = await openStale();
    const before = puts(h).length;
    fireEvent.click(within(card(2)).getByRole('switch', { name: /Required/ }));
    fireEvent.click(within(card(2)).getByRole('button', { name: 'Paragraph' }));
    await advance(30_000);
    expect(puts(h)).toHaveLength(before);
    fireEvent.click(screen.getByRole('button', { name: 'Load latest' }));
    expect(card(1).textContent).toContain('1. Server question');
    expect((screen.getByRole('button', { name: 'Add question' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
