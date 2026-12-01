import { describe, expect, it } from 'vitest';
import { qrPropsFromSearch } from './route.ts';

describe('QR window route', () => {
  it('US-033-AC1: the query string the Rust side builds becomes the view props', () => {
    // as built by display/spec.rs for name "Q&A = fun? 100% #1"
    const search = '?kind=class&name=Q%26A+%3D+fun%3F+100%25+%231&url=http%3A%2F%2Flocalhost%3A8787%2Fc%2FMN4K7Q';
    expect(qrPropsFromSearch(search)).toEqual({ kind: 'class', name: 'Q&A = fun? 100% #1', url: 'http://localhost:8787/c/MN4K7Q' });
    expect(qrPropsFromSearch('?kind=event&name=Annual+Community+Dinner&url=https%3A%2F%2Fask.example.org%2Ff%2FRT8W3H')).toEqual({
      kind: 'event',
      name: 'Annual Community Dinner',
      url: 'https://ask.example.org/f/RT8W3H',
    });
  });

  it.each([
    ['', 'nothing'],
    ['?kind=survey&name=X&url=https%3A%2F%2Fa.b%2Fc%2FMN4K7Q', 'unknown kind'],
    ['?kind=class&name=&url=https%3A%2F%2Fa.b%2Fc%2FMN4K7Q', 'empty name'],
    ['?kind=class&name=X', 'no url'],
    ['?kind=class&name=X&url=javascript%3Aalert(1)', 'non-http url'],
  ])('US-033-AC1: invalid props render no QR (%s: %s)', (search) => {
    expect(qrPropsFromSearch(search)).toBeNull();
  });
});
