import { describe, expect, it } from 'vitest';
import { setup, scenes } from './helpers';
import { live } from './live';

const home = scenes.home!;
const homes = home.markers.filter((m) => m.type === 'home');
const inside = (name: string) => home.zones.filter((z) => z.name === name).map((z) => z.area);

describe('the homes', () => {
  it.each(homes.map((m) => [m.name!, m] as const))('%s has all a cat needs, within reach', async (name, marker) => {
    const { life, put, go, world } = await live(null, home);
    const areas = inside(name);
    const wanted = new Map([['eat', 'edible'], ['drink', 'drinkable'], ['toilet', 'toilet'], ['sleep', 'sleepable'], ['scratch', 'scratchable']]);
    for (const [action, component] of wanted) {
      let found = false;
      for (const e of world.all()) {
        if (found || !e.component(component)) continue;
        const { x, z } = e.body.translation();
        if (!areas.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) continue;
        for (let i = 0; i < 8 && !found; i++) {
          const angle = (i / 8) * Math.PI * 2;
          put(x + Math.sin(angle) * 0.33, 0.04, z + Math.cos(angle) * 0.33, angle + Math.PI);
          go(0.1);
          found = life.target?.action === action;
        }
      }
      expect([action, found]).toEqual([action, true]);
    }
    expect(world.get(marker.sign!)).toBeDefined();
  });

  it('lets a cat walk from every bed to the street and back', async () => {
    const { cat, run } = await setup(home);
    // Through the rooms, the front door and the gate.
    const ways: Record<string, [number, number][]> = {
      'Rose cottage': [[-50.6, 9.0], [-50.6, 8.0], [-52.6, 8.0], [-53.1, 10], [-53.1, 19]],
      'Blue house': [[-73.4, 8.4], [-71.8, 8.4], [-71.0, 9.5], [-71.0, 8.1], [-67.7, 8.1], [-67.7, 10], [-67.7, 19]],
      'Stone house': [[-51.6, 39.5], [-51.6, 37.2], [-52.9, 36.6], [-52.95, 33], [-52.95, 28]],
    };
    const walk = ([x, z]: [number, number]) => {
      let last = Infinity;
      for (let i = 0; i < 60; i++) {
        const [dx, dz] = [x - cat.feet.x, z - cat.feet.z];
        last = Math.hypot(dx, dz);
        if (last < 0.15) break;
        run(0.1, { moveX: dx / last, moveZ: dz / last });
      }
      return last;
    };
    const stuck: string[] = [];
    for (const [name, way] of Object.entries(ways)) {
      cat.teleport(way[0]![0], 0.05, way[0]![1]);
      run(0.2);
      for (const point of [...way, ...[...way].reverse()]) {
        if (walk(point) > 0.15) stuck.push(`${name}: ${point} from ${cat.feet.x.toFixed(2)}, ${cat.feet.z.toFixed(2)}`);
      }
    }
    expect(stuck).toEqual([]);
  });
});
