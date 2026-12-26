import { describe, expect, it } from 'vitest';
import { roam } from './watch';

describe('a cat running about in the other homes', () => {
  // One walk says little, as it may end up in a tight corner by chance: two are averaged.
  it.each([[21, -53, 8], [22, -68, 8.6], [23, -53, 36], [24, -103, 5]])('stays out of solid things (%d)', async (seed, x, z) => {
    const walks = [await roam('home', seed, x, z), await roam('home', seed + 100, x, z)];
    expect((walks[0]!.share + walks[1]!.share) / 2, walks.map((w) => w.report.join('\n')).join('\n')).toBeLessThan(0.03);
  }, 30_000);
});
