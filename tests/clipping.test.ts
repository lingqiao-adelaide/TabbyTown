import { describe, it } from 'vitest';
import { playAtRandom } from './watch';

describe('the visible cat stays out of solid things', () => {
  it.each([
    ['test-room', 1, 4.4, 5.4], ['test-room', 2, 4.4, 5.4], ['test-room', 3, 4.4, 5.4], ['home', 4, 4.4, 5.4], ['home', 5, 8.5, 10],
  ])('while playing at random in %s (%d)', playAtRandom, 20_000);
});
