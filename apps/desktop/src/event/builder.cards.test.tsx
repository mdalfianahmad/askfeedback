import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { teardownHarness } from '../test/harness.tsx';
import { NEW_EVENT, advance, card, cards, formState, openEventCard, puts, select, tq, type } from './builder-test-utils.ts';

afterEach(teardownHarness);

const editorsIn = (el: HTMLElement) => within(el).queryByRole('textbox', { name: 'Question text' });
const selected = () => cards().findIndex((c) => editorsIn(c) !== null) + 1;
const addQuestion = () => screen.getByRole('button', { name: 'Add question' }) as HTMLButtonElement;
const textOf = (n: number) => (editorsIn(card(n)) as HTMLInputElement).value;
const body = (h: Parameters<typeof puts>[0], i = 0) => puts(h)[i]!.body as { questions: Array<{ id: string; text: string; type: string; required: boolean; options: string[] }> };

describe('US-041 add, edit, delete and duplicate questions', () => {
  it('US-041-AC1: Add question appends "Untitled question", Short answer, not required, and selects it', async () => {
    const { h } = await openEventCard(formState());
    expect(cards()).toHaveLength(5);
    fireEvent.click(addQuestion());
    expect(cards()).toHaveLength(6);
    expect(selected()).toBe(6);
    expect(textOf(6)).toBe('Untitled question');
    expect(within(card(6)).getByRole('button', { name: 'Short answer' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(card(6)).getByRole('switch', { name: /Required/ }).getAttribute('aria-checked')).toBe('false');
    await advance(600);
    const last = body(h).questions[5]!;
    expect([last.text, last.type, last.required, last.options]).toEqual(['Untitled question', 'short', false, []]);
  });

  it('US-041-AC2: only the selected card shows editors; the others show "n. text", an asterisk if required, the type and "k options"', async () => {
    await openEventCard(formState());
    expect(selected()).toBe(0);
    expect(screen.queryByRole('button', { name: 'Duplicate' })).toBeNull();
    const two = card(2).textContent!;
    expect(two).toContain('2. How did you hear about this event? *');
    expect(two).toContain('Multiple choice');
    expect(two).toContain('4 options');
    expect(card(1).textContent).not.toContain('*');
    expect(card(1).textContent).toContain('1. What did you enjoy most about the evening?');
    expect(card(1).textContent).toContain('Paragraph');
    expect(card(3).textContent).toContain('Checkboxes');
    expect(card(3).textContent).toContain('3 options');
    select(3);
    expect(selected()).toBe(3);
    // Only the selected card has editors; card 2 went back to its summary.
    expect(screen.getAllByRole('button', { name: 'Duplicate' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(1);
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(within(card(3)).getByRole('group', { name: 'Answer type' })).toBeTruthy();
    expect(card(2).textContent).toContain('2. How did you hear about this event? *');
    select(2);
    expect(selected()).toBe(2);
    expect(card(3).textContent).toContain('3. Which parts did you attend?');
  });

  it('US-041-AC2: one option reads "1 option"', async () => {
    const fs = formState();
    fs.form.questions = [tq(1, { type: 'multiple_choice', options: ['Only'] })];
    await openEventCard(fs);
    expect(card(1).textContent).toContain('1 option');
    expect(card(1).textContent).not.toContain('1 options');
  });

  it('US-041-AC3: Duplicate inserts a copy directly below with a new ID and selects it', async () => {
    const { h } = await openEventCard(formState());
    select(2);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(cards()).toHaveLength(6);
    expect(selected()).toBe(3);
    expect(textOf(3)).toBe('How did you hear about this event?');
    expect(card(4).textContent).toContain('4. Which parts did you attend?');
    await advance(600);
    const qs = body(h).questions;
    expect(qs).toHaveLength(6);
    expect(new Set(qs.map((q) => q.id)).size).toBe(6);
    expect(qs[2]!.id).not.toBe(qs[1]!.id);
    expect(qs[2]!.options).toEqual(qs[1]!.options);
    expect(qs[2]!.required).toBe(true);
  });

  it('US-041-AC3: editing the copy leaves the original untouched', async () => {
    await openEventCard(formState());
    select(1);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    type(editorsIn(card(2))!, 'Changed copy');
    select(1);
    expect(card(2).textContent).toContain('2. Changed copy');
    expect(editorsIn(card(2))).toBeNull();
    expect(textOf(1)).toBe('What did you enjoy most about the evening?');
  });

  it('US-041-AC4: Delete removes the question, selects the previous one, and Undo (5 s) restores it at the same position', async () => {
    const { h } = await openEventCard(formState());
    select(3);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(cards()).toHaveLength(4);
    expect(selected()).toBe(2);
    const toast = screen.getByRole('status', { name: 'Undo delete' });
    expect(toast.textContent).toBe('Question deleted. Undo');
    await advance(4900);
    expect(screen.queryByText(/Question deleted\./)).toBeTruthy();
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(cards()).toHaveLength(5);
    expect(selected()).toBe(3);
    expect(textOf(3)).toBe('Which parts did you attend?');
    select(1);
    expect(card(3).textContent).toContain('3. Which parts did you attend?');
    expect(card(3).textContent).toContain('3 options');
    expect(screen.queryByText(/Question deleted\./)).toBeNull();
    await advance(600);
    expect(body(h, puts(h).length - 1).questions.map((q) => q.text)[2]).toBe('Which parts did you attend?');
  });

  it('US-041-AC4: deleting the first question selects the next one', async () => {
    await openEventCard(formState());
    select(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(cards()).toHaveLength(4);
    expect(selected()).toBe(1);
    expect(textOf(1)).toBe('How did you hear about this event?');
  });

  it('US-041-AC4: after 5 seconds the message and Undo are gone and the question stays deleted', async () => {
    await openEventCard(formState());
    select(5);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(selected()).toBe(4);
    await advance(5100);
    expect(screen.queryByText(/Question deleted\./)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(cards()).toHaveLength(4);
  });

  it('US-041-AC4: a second delete replaces the message; Undo brings back only the latest', async () => {
    await openEventCard(formState());
    select(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(selected()).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(cards()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(cards()).toHaveLength(4);
    expect(textOf(1)).toBe('How did you hear about this event?');
    expect(card(2).textContent).toContain('2. Which parts did you attend?');
  });

  it('US-041-AC5: with no questions the list says "No questions yet. Add your first question."', async () => {
    const fs = formState({ sittingsCount: 0 }, NEW_EVENT);
    fs.form.questions = [];
    await openEventCard(fs, { item: NEW_EVENT });
    expect(screen.getByText('No questions yet. Add your first question.')).toBeTruthy();
    fireEvent.click(addQuestion());
    expect(screen.queryByText('No questions yet. Add your first question.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('No questions yet. Add your first question.')).toBeTruthy();
  });

  it('US-041-AC6: at 30 questions Add question and Duplicate are disabled with "Up to 30 questions."', async () => {
    const fs = formState();
    fs.form.questions = Array.from({ length: 29 }, (_, i) => tq(i + 1));
    await openEventCard(fs);
    expect(addQuestion().disabled).toBe(false);
    expect(screen.queryByText('Up to 30 questions.')).toBeNull();
    fireEvent.click(addQuestion());
    expect(cards()).toHaveLength(30);
    expect(addQuestion().disabled).toBe(true);
    expect(addQuestion().title).toBe('Up to 30 questions.');
    expect(screen.getByText('Up to 30 questions.')).toBeTruthy();
    const dup = screen.getByRole('button', { name: 'Duplicate' }) as HTMLButtonElement;
    expect(dup.disabled).toBe(true);
    expect(dup.title).toBe('Up to 30 questions.');
    fireEvent.click(dup);
    fireEvent.click(addQuestion());
    expect(cards()).toHaveLength(30);
    // Deleting one frees the limit again.
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(addQuestion().disabled).toBe(false);
  });

  it('US-041-AC7: an empty question text shows "Add the question text." on the card and the draft still saves', async () => {
    const { h } = await openEventCard(formState());
    select(1);
    type(editorsIn(card(1))!, '');
    expect(within(card(1)).getByText('Add the question text.')).toBeTruthy();
    select(2);
    expect(within(card(1)).getByText('Add the question text.')).toBeTruthy();
    await advance(600);
    expect(puts(h)).toHaveLength(1);
    expect(body(h).questions[0]!.text).toBe('');
    expect(screen.queryByText('Add a form title.')).toBeNull();
  });
});
