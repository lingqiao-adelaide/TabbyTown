import { describe, expect, it } from 'vitest';
import { RUBBISH } from '../src/config/life';
import { FRIENDSHIP } from '../src/config/people';
import { TUNING } from '../src/config/tuning';
import { EventBus } from '../src/engine/EventBus';
import { Layer } from '../src/engine/Physics';
import { People } from '../src/npc/People';
import { NO_INTENT } from '../src/player/CatController';
import type { PersonDef, SceneFile } from '../src/scene/schema';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { Rubbish, isRubbish } from '../src/systems/Rubbish';
import { scenes, sceneWith, setup } from './helpers';

const rosa: PersonDef = { id: 'person-rosa', person: 'rosa', position: [3, 0, 2], rotation: 180, pose: 'stand' };
const joe: PersonDef = { id: 'person-joe', person: 'joe', position: [15, 0, 15], rotation: 180, pose: 'stand' };

async function town(scene: SceneFile) {
  const base = await setup(scene);
  const { physics, world, cat } = base;
  const events = new EventBus<LifeEvents>();
  const seen: string[] = [];
  events.on('say', ({ text }) => seen.push(text));
  events.on('item:binned', () => seen.push('binned'));
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  const people = new People(physics, world, cat, life, events);
  const rubbish = new Rubbish(physics, world, cat);
  const go = (seconds: number) => {
    for (let i = 0; i < seconds / TUNING.step; i++) {
      world.beforeStep();
      cat.step(TUNING.step, NO_INTENT);
      physics.step();
      life.simulate(TUNING.step);
      people.simulate(TUNING.step);
    }
  };
  const lying = () => [...world.all()].filter((e) => isRubbish(e.prefabId));
  return { ...base, life, people, rubbish, go, lying, seen };
}
const bin = { id: 'bin', prefab: 'bin.metal', position: [0, 0, 1] as [number, number, number] };

describe('rubbish', () => {
  it('turns up beside some bins of the neighbourhood, now and then, where a cat can get at it', async () => {
    const { world, cat, rubbish, lying, physics, go, life } = await town({ ...scenes.home!, people: [], traffic: undefined });
    const bins = [...world.all()].filter((e) => e.component('bin'));
    expect(bins.length).toBeGreaterThan(8);
    const used = new Set<string>();
    for (let round = 0; round < 14; round++) {
      cat.teleport(...([[20, 0.1, 18.8], [-60, 0.1, 18.8], [40, 0.1, 6]] as [number, number, number][])[round % 3]!);
      for (let i = 0; i < 200; i++) rubbish.simulate(1);
      expect(lying().length).toBeLessThanOrEqual(RUBBISH.most);
      go(0.7);
      for (const thing of lying()) {
        const at = thing.body.translation();
        const near = bins.find((b) => Math.hypot(b.body.translation().x - at.x, b.body.translation().z - at.z) < 1.3);
        expect(near, `${thing.prefabId} at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`).toBeDefined();
        expect(Math.abs(at.y - near!.body.translation().y)).toBeLessThan(0.08);
        expect(physics.touchesBall({ x: at.x, y: at.y + 0.15, z: at.z }, 0.08, Layer.structure | Layer.furniture), `${thing.prefabId} at ${near!.id}, ${at.x.toFixed(2)}, ${at.z.toFixed(2)}`).toBe(false);
        used.add(near!.id);
        world.remove(thing.id);
      }
    }
    expect(used.size).toBeGreaterThan(5);
    expect(life.save().usedUp).toEqual([]);
  });

  it('never appears close to the cat', async () => {
    const { rubbish, lying } = await town(sceneWith([bin]));
    for (let i = 0; i < 3000; i++) rubbish.simulate(1);
    expect(lying()).toEqual([]);
  });

  it('can be put into the bin, which pleases those who see it', async () => {
    const { world, cat, life, people, go, seen } = await town({ ...sceneWith([bin, { id: 'can', prefab: 'rubbish.can', position: [0, 0.02, -0.8] }]), people: [rosa, joe] });
    const [near, far] = people.list;
    cat.teleport(0, 0.02, -1.05, 0);
    go(0.3);
    life.pickOrDrop();
    expect(life.inventory.mouth?.prefab).toBe('rubbish.can');
    cat.teleport(0, 0.02, 0.35, 0);
    go(0.3);
    expect(life.target?.action).toBe('bin');
    const before = near!.friendship;
    life.use();
    expect(seen).toContain('binned');
    expect(life.inventory.mouth).toBeNull();
    expect(world.get('can')).toBeUndefined();
    expect(near!.friendship - before).toBeCloseTo(FRIENDSHIP.tidy.seen);
    expect(near!.saying).not.toBe('');
    expect(far!.friendship).toBeCloseTo(FRIENDSHIP.tidy.heard);
    go(0.2);
    expect(life.target).toBeNull();
  });

  it('is all a bin takes', async () => {
    const { cat, life, go } = await town(sceneWith([bin]));
    life.inventory.hold({ id: 'yarn', prefab: 'ball.yarn' });
    cat.teleport(0, 0.02, 0.35, 0);
    go(0.3);
    expect(life.target).toBeNull();
  });
});
