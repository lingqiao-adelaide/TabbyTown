import { describe, expect, it } from 'vitest';
import { LIFE } from '../src/config/life';
import { EventBus } from '../src/engine/EventBus';
import { TUNING } from '../src/config/tuning';
import { NO_INTENT, type CatIntent } from '../src/player/CatController';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { deepWater } from '../src/systems/Water';
import { sceneWith, setup } from './helpers';

/** Every kind of deep water, and how high the cat stands beside it. */
const WATERS = [['pond', 0], ['pond.large', 0], ['fountain', 0.52]] as const;

async function beside(prefab: string, high: number) {
  const { world, physics, cat } = await setup(sceneWith([{ id: 'water', prefab, position: [0, 0, 0] }]));
  const events = new EventBus<LifeEvents>();
  const seen: string[] = [];
  events.on('cat:splash', () => seen.push('splash'));
  events.on('cat:fainted', ({ harm }) => seen.push(harm));
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  const go = (seconds: number, intent: Partial<CatIntent> = {}) => {
    for (let i = 0; i < seconds / TUNING.step; i++) {
      world.beforeStep();
      if (life.action) cat.settle(TUNING.step, life.action.stand, life.action.heading);
      else cat.step(TUNING.step, { ...NO_INTENT, ...(life.faint ? {} : intent) });
      physics.step();
      life.simulate(TUNING.step);
    }
  };
  const water = [...deepWater(world)][0]!;
  // On the bank or the rim, looking at the middle.
  const edge = high ? 1.76 : water.shallows + 0.06;
  cat.teleport(edge, high + 0.02, 0, -Math.PI / 2);
  go(0.3);
  return { world, cat, life, go, seen, water, edge };
}

describe.each(WATERS)('deep water: %s', (prefab, high) => {
  it('can be drunk from its edge, all the way round and for as long as the cat likes', async () => {
    const { cat, life, go, seen, edge, water } = await beside(prefab, high);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.26; // the middle of a side of the fountain
      cat.teleport(Math.cos(a) * edge, high + 0.02, Math.sin(a) * edge, Math.atan2(-Math.cos(a), -Math.sin(a)));
      life.status.needs.water = 30;
      go(0.2);
      expect(life.target?.action, `${i}`).toBe('drink');
      life.use();
      go(2.5);
      expect(life.status.needs.water).toBeGreaterThan(60);
      life.stop();
      go(0.3);
      expect(Math.hypot(cat.feet.x, cat.feet.z)).toBeGreaterThan(water.radius);
    }
    expect(seen).toEqual([]);
  });

  it('cannot be walked on: the cat falls in, drops what it has and faints', async () => {
    const { cat, life, go, seen, water } = await beside(prefab, high);
    life.inventory.hold({ id: 'yarn', prefab: 'ball.yarn' });
    for (let i = 0; i < 200 && !seen.length; i++) go(TUNING.step, { moveX: -1 });
    expect(seen).toEqual(['splash']);
    expect(life.inventory.mouth).toBeNull();
    // It cannot get out by itself, or do anything else.
    go(1, { moveX: 1, run: true, jumpPressed: true, jumpHeld: true });
    life.use();
    expect(life.action).toBeNull();
    expect(cat.feet.y).toBeLessThan(water.level - 0.12);
    expect(life.faint).toBeNull();
    go(LIFE.swim.seconds);
    expect(life.faint?.harm).toBe('deep');
    expect(seen).toEqual(['splash', 'deep']);
    // Wherever it wakes up, it is on its feet again.
    cat.teleport(5, 0.02, 5);
    life.comeRound();
    go(LIFE.faint.dizzy + 0.5);
    go(0.5, { moveX: 1 });
    expect(cat.feet.x).toBeGreaterThan(5.2);
    expect(life.status.health).toBeGreaterThan(60);
  });

  it('only soaks a relaxed cat, which gets out again', async () => {
    const { cat, life, go, seen, water } = await beside(prefab, high);
    life.status.relaxed = true;
    for (let i = 0; i < 200 && !seen.length; i++) go(TUNING.step, { moveX: -1 });
    go(LIFE.swim.seconds + 0.5);
    expect(Math.hypot(cat.feet.x, cat.feet.z)).toBeGreaterThan(water.radius);
    expect(life.status.health).toBe(100);
    expect(life.status.conditions.has('wet')).toBe(true);
    expect(seen).toEqual(['splash']);
  });
});
