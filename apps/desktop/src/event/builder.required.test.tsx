import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { teardownHarness } from '../test/harness.tsx';
import { advance, card, formState, openEventCard, puts, select } from './builder-test-utils.ts';

afterEach(teardownHarness);

const sw = (n: number) => within(card(n)).getByRole('switch', { name: /Required/ });
const track = (n: number) => sw(n).querySelector('.q-track') as HTMLElement;

describe('US-044 required toggle', () => {
  it('US-044-AC1: the Required switch has a green track when on, a neutral one when off, and the summary gets an asterisk', async () => {
    const { h } = await openEventCard(formState());
    select(1);
    expect(sw(1).getAttribute('aria-checked')).toBe('false');
    expect(track(1).style.background).toBe('rgb(184, 169, 143)');
    fireEvent.click(sw(1));
    expect(sw(1).getAttribute('aria-checked')).toBe('true');
    expect(track(1).style.background).toBe('rgb(20, 107, 58)');
    select(2);
    expect(card(1).textContent).toContain('1. What did you enjoy most about the evening? *');
    await advance(600);
    expect((puts(h)[0]!.body as { questions: Array<{ required: boolean }> }).questions[0]!.required).toBe(true);
  });

  it('US-044-AC1: switching it off removes the asterisk again', async () => {
    await openEventCard(formState());
    select(2);
    expect(sw(2).getAttribute('aria-checked')).toBe('true');
    expect(track(2).style.background).toBe('rgb(20, 107, 58)');
    fireEvent.click(sw(2));
    expect(track(2).style.background).toBe('rgb(184, 169, 143)');
    select(1);
    expect(card(2).textContent).not.toContain('*');
    expect(screen.queryAllByText('*')).toHaveLength(0);
  });
});
