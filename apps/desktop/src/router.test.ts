import { describe, expect, it } from 'vitest';
import { resolveItemRoute } from './router.ts';

describe('router hook for unknown items (US-018-AC4 is S7s; this is the hook)', () => {
  it('an item route for an unknown item resolves to Home; known or not-yet-loaded items stay', () => {
    expect(resolveItemRoute({ name: 'class', itemId: 'it_x' }, new Set(['it_y']))).toEqual({ name: 'home' });
    expect(resolveItemRoute({ name: 'event', itemId: 'it_y' }, new Set(['it_y']))).toEqual({ name: 'event', itemId: 'it_y' });
    expect(resolveItemRoute({ name: 'builder', itemId: 'it_x' })).toEqual({ name: 'builder', itemId: 'it_x' });
    expect(resolveItemRoute({ name: 'settings' }, new Set())).toEqual({ name: 'settings' });
  });
});
