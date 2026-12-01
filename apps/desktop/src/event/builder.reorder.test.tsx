import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { teardownHarness } from '../test/harness.tsx';
import { advance, card, cards, formState, openEventCard, puts, select } from './builder-test-utils.ts';

afterEach(teardownHarness);

const handle = (n: number) => within(card(n)).getByRole('button', { name: 'Drag to reorder' });
const order = () => cards().map((c) => c.textContent!.replace(/^(?:Question )?\d+\.?\s*/, '').slice(0, 14));
const dnd = { dataTransfer: { setData: () => {}, getData: () => '', effectAllowed: '', dropEffect: '' } };
const drag = (from: number, onto: number) => {
  fireEvent.dragStart(handle(from), dnd);
  fireEvent.dragOver(card(onto), dnd);
  fireEvent.drop(card(onto), dnd);
  fireEvent.dragEnd(handle(from > 0 ? from : 1), dnd);
};
const savedTexts = (h: Parameters<typeof puts>[0]) => (puts(h).at(-1)!.body as { questions: Array<{ text: string }> }).questions.map((q) => q.text.slice(0, 8));

describe('US-042 reorder questions', () => {
  it('US-042-AC1: every card has a "Drag to reorder" handle; only the selected card has Move up and Move down', async () => {
    await openEventCard(formState());
    expect(screen.getAllByRole('button', { name: 'Drag to reorder' })).toHaveLength(5);
    expect(screen.queryByRole('button', { name: 'Move up' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move down' })).toBeNull();
    select(3);
    expect(screen.getAllByRole('button', { name: 'Move up' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Move down' })).toHaveLength(1);
    expect(within(card(3)).getByRole('button', { name: 'Move up' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Drag to reorder' })).toHaveLength(5);
  });

  it('US-042-AC2: Move up renumbers at once, keeps the card selected, and the new order is saved', async () => {
    const { h } = await openEventCard(formState());
    select(3);
    fireEvent.click(screen.getByRole('button', { name: 'Move up' }));
    expect(within(card(2)).getByRole('textbox', { name: 'Question text' })).toBeTruthy();
    expect((within(card(2)).getByRole('textbox', { name: 'Question text' }) as HTMLInputElement).value).toBe('Which parts did you attend?');
    expect(within(card(2)).getByText('Question 2')).toBeTruthy();
    expect(card(3).textContent).toContain('3. How did you hear about this event? *');
    await advance(600);
    expect(savedTexts(h)).toEqual(['What did', 'Which pa', 'How did ', 'Anything', 'Your nam']);
  });

  it('US-042-AC2: Move down swaps with the next card', async () => {
    const { h } = await openEventCard(formState());
    select(1);
    fireEvent.click(screen.getByRole('button', { name: 'Move down' }));
    expect(card(1).textContent).toContain('1. How did you hear about this event?');
    expect((within(card(2)).getByRole('textbox', { name: 'Question text' }) as HTMLInputElement).value).toBe('What did you enjoy most about the evening?');
    await advance(600);
    expect(savedTexts(h).slice(0, 2)).toEqual(['How did ', 'What did']);
  });

  it('US-042-AC2: dragging a handle onto another card moves the question there, renumbers, and saves', async () => {
    const { h } = await openEventCard(formState());
    drag(4, 2);
    expect(card(2).textContent).toContain('2. Anything we should change next time?');
    expect(card(3).textContent).toContain('3. How did you hear about this event? *');
    await advance(600);
    expect(savedTexts(h)).toEqual(['What did', 'Anything', 'How did ', 'Which pa', 'Your nam']);
  });

  it('US-042-AC2: dragging a card down puts it at the card it was dropped on', async () => {
    await openEventCard(formState());
    drag(1, 4);
    expect(order().map((t) => t.slice(0, 6))).toEqual(['How di', 'Which ', 'Anythi', 'What d', 'Your n']);
  });

  it('US-042-AC2: dropping a card on itself changes nothing and saves nothing', async () => {
    const { h } = await openEventCard(formState());
    drag(2, 2);
    await advance(2000);
    expect(puts(h)).toHaveLength(0);
  });

  it('US-042-AC2: a drop with no drag in progress changes nothing', async () => {
    const { h } = await openEventCard(formState());
    fireEvent.drop(card(3), dnd);
    await advance(2000);
    expect(puts(h)).toHaveLength(0);
    expect(card(3).textContent).toContain('3. Which parts did you attend?');
  });

  it('US-042-AC3: Move up is disabled on the first card and Move down on the last', async () => {
    await openEventCard(formState());
    select(1);
    expect((screen.getByRole('button', { name: 'Move up' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Move down' }) as HTMLButtonElement).disabled).toBe(false);
    select(5);
    expect((screen.getByRole('button', { name: 'Move up' }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: 'Move down' }) as HTMLButtonElement).disabled).toBe(true);
    // Clicking a disabled button moves nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Move down' }));
    expect((within(card(5)).getByRole('textbox', { name: 'Question text' }) as HTMLInputElement).value).toBe('Your name (optional)');
  });
});
