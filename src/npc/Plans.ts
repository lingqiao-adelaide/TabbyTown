import type { PersonDef, SpotDef } from '../scene/schema';

/** The same number between 0 and 1 for the same words, in every player's game. */
export function chance(...words: (string | number)[]): number {
  let n = 2166136261;
  for (const c of words.join('|')) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  n = Math.imul(n ^ (n >>> 15), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

/** Nobody is on time to the minute: up to this many hours early or late. */
const LOOSE = 0.3;

/**
 * Where everyone wants to be at a moment. It depends only on the time, so games that
 * play together agree without talking about it.
 */
export function plansAt(people: readonly PersonDef[], spots: ReadonlyMap<string, SpotDef>, total: number): Map<string, SpotDef> {
  const wanted = new Map<string, SpotDef>();
  const taken = new Set<string>();
  for (const { id, plan } of people) {
    if (!plan?.length) continue;
    // The last entry that has begun, looking back into yesterday if need be.
    const today = Math.floor(total / 24);
    let entry = plan.at(-1)!;
    let day = today - 1;
    for (const item of plan) {
      if (today * 24 + item.at + (chance(id, today, item.at) * 2 - 1) * LOOSE > total) break;
      [entry, day] = [item, today];
    }
    const first = Math.floor(chance(id, day, entry.at, 'where') * entry.spots.length);
    const order = entry.spots.map((_, i) => entry.spots[(first + i) % entry.spots.length]!);
    const spot = order.find((s) => !taken.has(s)) ?? order[0]!;
    const def = spots.get(spot);
    if (!def) continue;
    if (def.pose !== 'inside' && !def.stroll) taken.add(spot);
    wanted.set(id, def);
  }
  return wanted;
}
