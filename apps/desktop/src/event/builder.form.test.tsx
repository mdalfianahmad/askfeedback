import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { teardownHarness } from '../test/harness.tsx';
import { NEW_EVENT, advance, formState, openEventCard, puts, type } from './builder-test-utils.ts';

afterEach(teardownHarness);

const title = () => screen.getByRole('textbox', { name: 'Form title' }) as HTMLInputElement;
const description = () => screen.getByRole('textbox', { name: 'Form description' }) as HTMLTextAreaElement | HTMLInputElement;

describe('US-040 title and description', () => {
  it('US-040-AC1: the title shows the form title (the event name by default) and accepts 120 code points, not 121', async () => {
    const fs = formState();
    await openEventCard(fs);
    expect(title().value).toBe('Open House 2026');
    type(title(), 'é'.repeat(119) + '😀');
    expect([...title().value].length).toBe(120);
    type(title(), 'x'.repeat(121));
    expect([...title().value].length).toBe(120);
  });

  it('US-040-AC1: emptied, the title shows "Add a form title." and nothing is saved until it is filled', async () => {
    const fs = formState();
    const { h } = await openEventCard(fs);
    type(title(), '');
    expect(screen.getByText('Add a form title.')).toBeTruthy();
    await advance(2000);
    expect(puts(h)).toHaveLength(0);
    type(title(), 'Dinner feedback');
    expect(screen.queryByText('Add a form title.')).toBeNull();
    await advance(600);
    expect(puts(h)).toHaveLength(1);
    expect((puts(h)[0]!.body as { title: string }).title).toBe('Dinner feedback');
  });

  it('US-040-AC1: a whitespace-only title is empty too and is not saved', async () => {
    const fs = formState();
    const { h } = await openEventCard(fs);
    type(title(), '   ');
    expect(screen.getByText('Add a form title.')).toBeTruthy();
    await advance(2000);
    expect(puts(h)).toHaveLength(0);
  });

  it('US-040-AC2: the description accepts 500 code points and shows a counter from 450', async () => {
    const fs = formState();
    await openEventCard(fs);
    type(description(), 'a'.repeat(449));
    expect(screen.queryByText(/ \/ 500$/)).toBeNull();
    type(description(), 'a'.repeat(450));
    expect(screen.getByText('450 / 500')).toBeTruthy();
    type(description(), 'a'.repeat(501));
    expect([...description().value].length).toBe(500);
    expect(screen.getByText('500 / 500')).toBeTruthy();
  });
});

describe('US-047 questions persist between sittings', () => {
  it('US-047-AC2: with a past sitting the intro says the questions were kept from the last time', async () => {
    await openEventCard(formState());
    expect(
      screen.getByText("These questions were kept from the last time you ran this event. Edit or delete any of them. Each question becomes a column in this event's spreadsheet."),
    ).toBeTruthy();
  });

  it('US-047-AC2: with no past sitting the intro says to add the questions', async () => {
    await openEventCard(formState({ sittingsCount: 0 }, NEW_EVENT), { item: NEW_EVENT });
    expect(screen.getByText("Add the questions people will answer. Each question becomes a column in this event's spreadsheet.")).toBeTruthy();
    expect(screen.queryByText(/were kept from the last time/)).toBeNull();
  });
});
