import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { teardownHarness } from '../test/harness.tsx';
import { advance, card, formState, openEventCard, puts, select, tq, type } from './builder-test-utils.ts';

afterEach(teardownHarness);

const optionInputs = (n: number) => within(card(n)).queryAllByRole('textbox', { name: 'Option text' }) as HTMLInputElement[];
const optionTexts = (n: number) => optionInputs(n).map((i) => i.value);
const pill = (n: number, name: string) => within(card(n)).getByRole('button', { name });
const lastBody = (h: Parameters<typeof puts>[0]) => puts(h)[puts(h).length - 1]!.body as { questions: Array<{ text: string; type: string; options: string[] }> };

describe('US-043 question types and options', () => {
  it('US-043-AC1: the type pills read Short answer, Paragraph, Multiple choice, Checkboxes, and the current one is pressed', async () => {
    await openEventCard(formState());
    select(2);
    const group = within(card(2)).getByRole('group', { name: 'Answer type' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Short answer', 'Paragraph', 'Multiple choice', 'Checkboxes']);
    expect(pill(2, 'Multiple choice').getAttribute('aria-pressed')).toBe('true');
    expect(pill(2, 'Short answer').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(pill(2, 'Checkboxes'));
    expect(pill(2, 'Checkboxes').getAttribute('aria-pressed')).toBe('true');
    expect(pill(2, 'Multiple choice').getAttribute('aria-pressed')).toBe('false');
  });

  it('US-043-AC1: switching a text question to a choice type with no options adds "Option 1"', async () => {
    const { h } = await openEventCard(formState());
    select(5);
    fireEvent.click(pill(5, 'Multiple choice'));
    expect(optionTexts(5)).toEqual(['Option 1']);
    select(1);
    fireEvent.click(pill(1, 'Checkboxes'));
    expect(optionTexts(1)).toEqual(['Option 1']);
    await advance(600);
    const qs = lastBody(h).questions;
    expect([qs[0]!.type, qs[0]!.options, qs[4]!.type, qs[4]!.options]).toEqual(['checkboxes', ['Option 1'], 'multiple_choice', ['Option 1']]);
  });

  it('US-043-AC1: switching between the two choice types keeps the options', async () => {
    await openEventCard(formState());
    select(2);
    fireEvent.click(pill(2, 'Checkboxes'));
    expect(optionTexts(2)).toEqual(['Friend or family', 'Social media', 'Poster or flyer', 'Other']);
  });

  it('US-043-AC2: choice to text and back restores the earlier options, edited ones included; the text type is saved without options', async () => {
    const { h } = await openEventCard(formState());
    select(2);
    type(optionInputs(2)[1]!, 'Instagram');
    fireEvent.click(pill(2, 'Short answer'));
    expect(optionInputs(2)).toHaveLength(0);
    await advance(600);
    expect(lastBody(h).questions[1]).toMatchObject({ type: 'short', options: [] });
    fireEvent.click(pill(2, 'Multiple choice'));
    expect(optionTexts(2)).toEqual(['Friend or family', 'Instagram', 'Poster or flyer', 'Other']);
    await advance(600);
    expect(lastBody(h).questions[1]!.options).toEqual(['Friend or family', 'Instagram', 'Poster or flyer', 'Other']);
  });

  it('US-043-AC2: the memory belongs to its own question', async () => {
    await openEventCard(formState());
    select(2);
    fireEvent.click(pill(2, 'Paragraph'));
    select(3);
    fireEvent.click(pill(3, 'Short answer'));
    fireEvent.click(pill(3, 'Checkboxes'));
    expect(optionTexts(3)).toEqual(['Dinner', 'Performance', 'Silent auction']);
    select(2);
    fireEvent.click(pill(2, 'Multiple choice'));
    expect(optionTexts(2)).toEqual(['Friend or family', 'Social media', 'Poster or flyer', 'Other']);
  });

  it('US-043-AC3: "+ Add option" appends "Option n"; each option has a "Remove option" button', async () => {
    const { h } = await openEventCard(formState());
    select(3);
    expect(within(card(3)).getAllByRole('button', { name: 'Remove option' })).toHaveLength(3);
    fireEvent.click(within(card(3)).getByRole('button', { name: '+ Add option' }));
    expect(optionTexts(3)).toEqual(['Dinner', 'Performance', 'Silent auction', 'Option 4']);
    fireEvent.click(within(card(3)).getAllByRole('button', { name: 'Remove option' })[1]!);
    expect(optionTexts(3)).toEqual(['Dinner', 'Silent auction', 'Option 4']);
    fireEvent.click(within(card(3)).getByRole('button', { name: '+ Add option' }));
    expect(optionTexts(3).at(-1)).toBe('Option 4');
    await advance(600);
    expect(lastBody(h).questions[2]!.options).toEqual(['Dinner', 'Silent auction', 'Option 4', 'Option 4']);
  });

  it('US-043-AC3: at 20 options Add option is disabled; removing one enables it again', async () => {
    const fs = formState();
    fs.form.questions = [tq(1, { type: 'checkboxes', options: Array.from({ length: 19 }, (_, i) => `Choice ${i + 1}`) })];
    await openEventCard(fs);
    select(1);
    const add = () => within(card(1)).getByRole('button', { name: '+ Add option' }) as HTMLButtonElement;
    expect(add().disabled).toBe(false);
    fireEvent.click(add());
    expect(optionInputs(1)).toHaveLength(20);
    expect(add().disabled).toBe(true);
    fireEvent.click(add());
    expect(optionInputs(1)).toHaveLength(20);
    fireEvent.click(within(card(1)).getAllByRole('button', { name: 'Remove option' })[0]!);
    expect(add().disabled).toBe(false);
  });

  it('US-043-AC3: an option text is cut at 100 code points', async () => {
    await openEventCard(formState());
    select(2);
    type(optionInputs(2)[0]!, 'x'.repeat(101));
    expect([...optionInputs(2)[0]!.value]).toHaveLength(100);
  });

  it('US-043-AC4: duplicate option texts (trimmed, ignoring case) show "Each option must be different." on the card', async () => {
    await openEventCard(formState());
    select(2);
    expect(within(card(2)).queryByText('Each option must be different.')).toBeNull();
    type(optionInputs(2)[1]!, '  FRIEND or family ');
    expect(within(card(2)).getByText('Each option must be different.')).toBeTruthy();
    select(1);
    expect(within(card(2)).getByText('Each option must be different.')).toBeTruthy();
    select(2);
    type(optionInputs(2)[1]!, 'Social media');
    expect(within(card(2)).queryByText('Each option must be different.')).toBeNull();
  });

  it('US-043-AC4: two empty options are not duplicates (an empty option is a different problem)', async () => {
    await openEventCard(formState());
    select(2);
    type(optionInputs(2)[0]!, '');
    type(optionInputs(2)[1]!, '  ');
    expect(within(card(2)).queryByText('Each option must be different.')).toBeNull();
  });

  it('US-043-AC5: Short answer and Paragraph show a disabled sample field "Short answer text" or "Long answer text"', async () => {
    await openEventCard(formState());
    select(5);
    const short = within(card(5)).getByDisplayValue('Short answer text') as HTMLInputElement;
    expect(short.disabled).toBe(true);
    expect(within(card(5)).queryByDisplayValue('Long answer text')).toBeNull();
    fireEvent.click(pill(5, 'Paragraph'));
    expect((within(card(5)).getByDisplayValue('Long answer text') as HTMLInputElement).disabled).toBe(true);
    expect(within(card(5)).queryByDisplayValue('Short answer text')).toBeNull();
    fireEvent.click(pill(5, 'Multiple choice'));
    expect(within(card(5)).queryByDisplayValue('Long answer text')).toBeNull();
    expect(within(card(5)).queryByDisplayValue('Short answer text')).toBeNull();
  });
});
