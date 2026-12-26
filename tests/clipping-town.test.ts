import { describe, it } from 'vitest';
import { playAtRandom } from './watch';

describe('the visible cat stays out of solid things', () => {
  it.each([
    ['home', 6, 5, 12], ['home', 7, 8.5, 19], ['home', 8, 21, 9], ['home', 9, 22, 15.6], ['home', 10, 50, 6],
  ])('while playing at random in %s (%d)', playAtRandom, 20_000);
});
