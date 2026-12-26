import { describe, expect, it } from 'vitest';
import { setup, scenes } from './helpers';
import { live } from './live';

describe('the home scene', () => {
  it('settles without anything breaking', async () => {
    const { go, broken, world } = await live(null, scenes.home);
    const before = new Map([...world.all()].map((e) => [e.id, { ...e.body.translation() }]));
    go(3);
    expect(broken).toEqual([]);
    for (const e of world.all()) {
      const was = before.get(e.id)!;
      const now = e.body.translation();
      expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z), e.id).toBeLessThan(0.12);
    }
  });
  it.each([
    ['food', 'eat', 5.1, 0.02, 0.75, 180], ['water', 'drink', 5.45, 0.02, 0.75, 180], ['litter', 'toilet', -0.6, 0.02, 7.3, 0],
    ['bed', 'sleep', -2.3, 0.6, 1.6, 0], ['sofa', 'sleep', 0.65, 0.55, 4.2, 0], ['counter', 'drink', 2.6, 0.93, 0.5, 130],
    ['pond', 'drink', 12.4, 0.02, 13.0, 0], ['post', 'scratch', 3.6, 0.02, 3.75, 180], ['den', 'sleep', -0.62, 0.05, 4.0, 0],
    ['dirt', 'toilet', -4.5, 0.02, 10.6, 0],
  ])('%s offers %s', async (id, action, x, y, z, degrees) => {
    const { life, put, go } = await live(null, scenes.home);
    put(x, y, z, (degrees * Math.PI) / 180);
    go(0.2);
    expect([life.target?.entity.id, life.target?.action]).toEqual([id, action]);
  });
  it('lets the cat through every flap, both ways', async () => {
    const { cat, run, world } = await setup(scenes.home);
    const stuck: string[] = [];
    for (const wall of scenes.home!.structures) {
      if (wall.type !== 'wall') continue;
      const [[x0, z0], [x1, z1]] = [wall.from, wall.to];
      const length = Math.hypot(x1 - x0, z1 - z0);
      const [ux, uz] = [(x1 - x0) / length, (z1 - z0) / length];
      for (const flap of (wall.openings ?? []).filter((o) => o.type === 'catflap')) {
        for (const side of [1, -1]) {
          const [dx, dz] = [-uz * side, ux * side];
          const [x, z] = [x0 + ux * flap.at, z0 + uz * flap.at];
          cat.teleport(x - dx * 0.7, 0.05, z - dz * 0.7, Math.atan2(dx, dz));
          run(0.2);
          run(1.2, { moveX: dx, moveZ: dz });
          const past = (cat.feet.x - x) * dx + (cat.feet.z - z) * dz;
          if (past < 0.35) stuck.push(`${wall.id} heading ${dx.toFixed()},${dz.toFixed()}: got to ${past.toFixed(2)} (${cat.feet.x.toFixed(2)}, ${cat.feet.y.toFixed(2)}, ${cat.feet.z.toFixed(2)}) in ${world.zoneAt(x, z)?.id}`);
        }
      }
    }
    expect(stuck).toEqual([]);
  });
});
