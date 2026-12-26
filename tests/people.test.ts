import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/config/items';
import { FRIENDSHIP, PEOPLE } from '../src/config/people';
import { TUNING } from '../src/config/tuning';
import { EventBus } from '../src/engine/EventBus';
import { People } from '../src/npc/People';
import { NO_INTENT } from '../src/player/CatController';
import type { ObjectDef, PersonDef, SceneFile } from '../src/scene/schema';
import { sharing } from '../src/config/people';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { sceneWith, setup, scenes } from './helpers';

const rosa: PersonDef = { id: 'person-rosa', person: 'rosa', position: [0, 0, 1], rotation: 180, pose: 'stand' };
const ines: PersonDef = { id: 'person-ines', person: 'ines', position: [0, 0, 1], rotation: 180, pose: 'sit' };

async function town(people: PersonDef[], objects: ObjectDef[] = [], scene: SceneFile = { ...sceneWith(objects), people }) {
  const base = await setup(scene);
  const { physics, world, cat } = base;
  const events = new EventBus<LifeEvents>();
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  const crowd = new People(physics, world, cat, life, events);
  const go = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / TUNING.step); i++) {
      world.beforeStep();
      if (life.action) cat.settle(TUNING.step, life.action.stand, life.action.heading);
      else cat.step(TUNING.step, NO_INTENT);
      physics.step();
      world.interpolate(1);
      life.simulate(TUNING.step);
      crowd.simulate(TUNING.step);
      each?.();
    }
  };
  return { ...base, life, crowd, go, events, who: crowd.list[0]! };
}

describe('the people in the files', () => {
  it('all have a model, likes and gifts that exist', () => {
    for (const [id, who] of Object.entries(PEOPLE)) {
      expect(existsSync(`public/assets/people/${who.look}.glb`), id).toBe(true);
      for (const item of [...who.likes, ...(who.gives ? [who.gives] : [])]) expect(ITEMS[item], `${id}: ${item}`).toBeDefined();
    }
  });
  it('everyone in the catalogue can be met somewhere', () => {
    const met = new Set(Object.values(scenes).flatMap((scene) => scene.people?.map((p) => p.person) ?? []));
    expect([...met].sort()).toEqual(Object.keys(PEOPLE).sort());
  });
});

describe('meeting people', () => {
  it('a standing person crouches to stroke the cat, then gets up', async () => {
    const { cat, life, go, who } = await town([rosa]);
    cat.teleport(0, 0.02, 0.2, 0);
    go(0.3);
    expect(life.target?.action).toBe('pet');
    life.use();
    go(3);
    expect(who.stance).toBe('crouch');
    expect(who.stroking).toBe(true);
    expect(who.friendship).toBeGreaterThan(4);
    const gap = Math.hypot(cat.feet.x, cat.feet.z - 1);
    expect(gap).toBeGreaterThan(0.5);
    expect(gap).toBeLessThan(0.75);
    life.use();
    go(3);
    expect(life.action).toBeNull();
    expect(who.stance).toBe('stand');
  });
  it('the cat can curl up in a lap', async () => {
    const { cat, life, go, who } = await town([ines]);
    cat.teleport(0, 0.7, 0.78, 0);
    go(0.8);
    expect(cat.feet.y).toBeGreaterThan(0.5);
    expect(life.target?.action).toBe('sleep');
    life.status.needs.energy = 40;
    life.use();
    go(4);
    expect(life.asleep).toBe(true);
    expect(cat.feet.y).toBeGreaterThan(0.5);
    expect(who.friendship).toBeGreaterThan(3);
  });
  it('a present they like makes them much fonder than another one', async () => {
    const give = async (prefab: string) => {
      const { cat, life, go, who } = await town([rosa]);
      cat.teleport(0, 0.02, 0.2, 0);
      go(0.3);
      life.inventory.hold({ id: 'gift', prefab });
      life.use();
      expect(life.inventory.mouth).toBeNull();
      return who.friendship;
    };
    expect(await give('flower')).toBe(FRIENDSHIP.gift.liked);
    expect(await give('sock')).toBe(FRIENDSHIP.gift.other);
  });
  it('a friend shares food, but only now and then', async () => {
    const { cat, life, go, who, world } = await town([rosa]);
    who.friendship = 80;
    cat.teleport(0, 0.02, 0.2, 0);
    go(7);
    life.use();
    go(2);
    life.use();
    go(6);
    const snacks = [...world.all()].filter((e) => e.id.startsWith('snack-'));
    expect(snacks.map((e) => e.prefabId)).toEqual(['pastry']);
    expect(snacks[0]!.body.translation().y).toBeGreaterThan(-0.05);
  });
  it('the fonder people are, the more often they share', async () => {
    const meals = async (friendship: number) => {
      const { cat, go, who, world, events } = await town([rosa]);
      cat.teleport(0, 0.02, 0.2, 0);
      let next = 0;
      let t = 0;
      go(420, () => {
        who.friendship = friendship;
        if ((t += TUNING.step) < next) return;
        next = t + 4;
        events.emit('cat:meow', { sad: false });
      });
      return [...world.all()].filter((e) => e.id.startsWith('snack-')).length;
    };
    const [stranger, liked, best] = [await meals(5), await meals(20), await meals(90)];
    expect(stranger).toBe(0);
    expect(liked).toBeGreaterThan(0);
    expect(best).toBeGreaterThan(liked + 3);
    expect(sharing(90).chance).toBeGreaterThan(sharing(20).chance);
  });
  it('minds a cat that relieves itself beside them, unless there is a wall between', async () => {
    const mess = async (z: number, wall = false) => {
      const { cat, life, go, who, world } = await town([rosa], [], { ...sceneWith([], wall ? [{ id: 'fence', type: 'wall', from: [-3, 0.2], to: [3, 0.2], height: 2.5, thickness: 0.1, material: 'plaster.white' }] : []), people: [rosa] });
      who.friendship = 60;
      cat.teleport(0, 0.02, z, 0);
      go(0.3);
      const before = who.friendship;
      life.status.needs.toilet = 0;
      go(0.1);
      expect([...world.all()].some((e) => e.prefabId === 'puddle')).toBe(true);
      const after = who.friendship;
      // Nobody feeds such a cat for a while.
      for (let i = 0; i < 6; i++) { life.sinceMeow = 9; life.meow(); go(5); }
      return { lost: Math.round(before - after), fed: [...world.all()].some((e) => e.id.startsWith('snack-')) };
    };
    expect(await mess(-0.3)).toEqual({ lost: -FRIENDSHIP.pee.floor, fed: false });
    expect((await mess(-9)).lost).toBe(0);
    expect((await mess(-0.6, true)).lost).toBe(0);
  });
  it('minds a dirt patch being used at their feet a little, and a litter box not at all', async () => {
    const use = async (prefab: string) => {
      const { cat, life, go, who } = await town([rosa], [{ id: 'spot', prefab, position: [0, 0, 0] }]);
      who.friendship = 60;
      cat.teleport(0, 0.1, 0, 0);
      go(0.4);
      life.status.needs.toilet = 30;
      expect(life.target?.action).toBe('toilet');
      life.use();
      go(1);
      return Math.round(60 - who.friendship);
    };
    expect(await use('dirt-patch')).toBe(-FRIENDSHIP.pee.garden);
    expect(await use('litter-box')).toBe(0);
  });
  it('claws and broken things cost friendship', async () => {
    const { cat, life, go, who, events } = await town([rosa]);
    who.friendship = 20;
    cat.teleport(0, 0.02, 0.45, 0);
    go(0.3);
    life.swat();
    go(0.1);
    expect(who.friendship).toBeLessThan(20);
    const after = who.friendship;
    events.emit('item:broken', { id: 'x', at: { x: 1, y: 0, z: 1 } });
    expect(who.friendship).toBeLessThan(after);
  });
  it('friendships survive saving, also in saves from before there were people', async () => {
    const a = await town([rosa]);
    a.who.met = true;
    a.who.friendship = 42;
    const b = await town([rosa]);
    b.crowd.load(a.crowd.save());
    expect(b.who.friendship).toBe(42);
    b.crowd.load(undefined);
    expect(b.who.friendship).toBe(42);
  });
});

describe('walkers', () => {
  it('stop for a cat in the way', async () => {
    const { cat, go, who } = await town([{ ...rosa, position: [0, 0, -4], rotation: 0, route: [[0, -4], [0, 8]] }]);
    cat.teleport(0, 0.02, 0, 0);
    let nearest = Infinity;
    go(4, () => (nearest = Math.min(nearest, Math.hypot(who.position.x, who.position.z))));
    expect(nearest).toBeGreaterThan(0.5);
    expect(nearest).toBeLessThan(1.1);
  });
});
