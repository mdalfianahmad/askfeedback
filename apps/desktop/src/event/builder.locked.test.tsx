import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { teardownHarness } from '../test/harness.tsx';
import { advance, card, cards, formState, openEventCard, type } from './builder-test-utils.ts';

afterEach(teardownHarness);

const LOCKED = 'Questions are locked while responses are being collected. Stop the session to edit them.';
const title = () => screen.getByRole('textbox', { name: 'Form title' }) as HTMLInputElement;

function expectLockedView() {
  expect(screen.getByText(LOCKED)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Go to live count' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Start collecting responses/ })).toBeNull();
  expect(cards()).toHaveLength(5);
  expect(screen.queryByRole('textbox', { name: 'Question text' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Add question' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Duplicate' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Drag to reorder' })).toBeNull();
  expect(title().disabled || title().readOnly).toBe(true);
}

describe('US-046 questions locked while open', () => {
  it('US-046-AC2: the builder of an open event shows read-only cards, the locked message and "Go to live count"; Start is hidden', async () => {
    await openEventCard(formState({ open: true }));
    expectLockedView();
    expect(card(2).textContent).toContain('2. How did you hear about this event? *');
    // Clicking a card selects nothing.
    fireEvent.click(card(2));
    expect(screen.queryByRole('textbox', { name: 'Question text' })).toBeNull();
    expect(screen.queryByText(/Your last change wasn't saved because the session started\./)).toBeNull();
  });

  it('US-046-AC2: "Go to live count" leaves the builder for the live screen', async () => {
    await openEventCard(formState({ open: true }));
    fireEvent.click(screen.getByRole('link', { name: 'Go to live count' }));
    await screen.findByTestId('screen-name');
    expect(screen.queryByText(LOCKED)).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Form title' })).toBeNull();
  });

  it('US-046-AC4: a save that returns SESSION_OPEN switches to the locked view with "Your last change wasn\'t saved because the session started."', async () => {
    const fs = formState();
    await openEventCard(fs);
    expect(screen.queryByText(LOCKED)).toBeNull();
    fs.open = true; // another laptop pressed Start
    type(title(), 'Too late');
    await advance(600);
    expect(screen.getByText("Your last change wasn't saved because the session started.")).toBeTruthy();
    expectLockedView();
    // It does not keep retrying.
    await advance(30_000);
    expect(screen.getAllByText(LOCKED)).toHaveLength(1);
  });

  it('US-046-AC4: the locked view needs no confirmation to leave', async () => {
    const fs = formState();
    await openEventCard(fs);
    fs.open = true;
    type(title(), 'Too late');
    await advance(600);
    fireEvent.click(screen.getByRole('link', { name: 'All classes and events' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('heading', { name: /Your classes and/ })).toBeTruthy();
  });
});
