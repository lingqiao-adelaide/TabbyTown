import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/config/items';
import { LIFE, NEEDS } from '../src/config/life';
import { createPrefabs } from '../src/content';
import { Inventory } from '../src/systems/Inventory';
import { Save } from '../src/systems/Save';
import { Status } from '../src/systems/Status';
import type { ObjectDef } from '../src/scene/schema';
import { sceneWith } from './helpers';
import { live } from './live';

describe('status', () => {
  it('needs fall at their own pace and stop at zero', () => {
    const status = new Status();
    for (const need of NEEDS) status.needs[need] = 100;
    for (let i = 0; i < 60; i++) status.update(1, { running: false, asleep: false });
    expect(status.needs.water).toBeCloseTo(100 - 100 / LIFE.minutesToEmpty.water, 1);
    for (let i = 0; i < 2000; i++) status.update(1, { running: true, asleep: false });
    for (const need of NEEDS) expect(status.needs[need]).toBe(0);
    expect(status.canRun).toBe(false);
    expect(status.mood).toBe('grumpy');
  });
  it('announces a low need once', () => {
    const low: string[] = [];
    const status = new Status((n) => low.push(n));
    status.needs.food = 30;
    status.add('food', -10);
    status.add('food', -10);
    expect(low).toEqual(['food']);
  });
  it('relaxed mode keeps needs up', () => {
    const status = new Status();
    status.relaxed = true;
    status.update(600, { running: true, asleep: false });
    expect(status.needs).toEqual(LIFE.start);
  });
});

describe('inventory', () => {
  const make = () => new Inventory((prefab) => ITEMS[prefab]?.size === 'small');
  it('moves things between mouth, pouch and den without losing any', () => {
    const inv = make();
    inv.hold({ id: 'a', prefab: 'treat' });
    expect(inv.hold({ id: 'b', prefab: 'treat' })).toBe(false);
    expect(inv.stash()).toBe('ok');
    inv.hold({ id: 'b', prefab: 'feather' });
    expect(inv.take(0)).toBe(true); // swaps
    expect([inv.mouth!.id, inv.pouch[0]!.id]).toEqual(['a', 'b']);
    inv.storeInDen();
    inv.hold({ id: 's', prefab: 'sock' });
    expect(inv.stash()).toBe('too-big');
    expect(inv.take(0)).toBe(false); // the sock cannot go into the pouch
    expect(inv.takeFromDen(0)).toBe(false);
    expect(inv.all().map((i) => i.id).sort()).toEqual(['a', 'b', 's']);
  });
  it('says when the pouch is full', () => {
    const inv = make();
    for (let i = 0; i < LIFE.pouchSlots; i++) {
      inv.hold({ id: `${i}`, prefab: 'treat' });
      inv.stash();
    }
    inv.hold({ id: 'x', prefab: 'treat' });
    expect(inv.stash()).toBe('full');
    expect(inv.mouth!.id).toBe('x');
  });
});

it('every item exists as an object that can be carried', () => {
  const prefabs = createPrefabs();
  for (const id of Object.keys(ITEMS)) {
    expect(prefabs.get(id).components?.some((c) => c.type === 'carryable'), id).toBe(true);
  }
});

describe('using things', () => {
  it('drinks until full, which lowers the bowl and fills the bladder', async () => {
    const { life, go } = await live([{ id: 'bowl', prefab: 'bowl.water', position: [0, 0, 0.35] }]);
    life.status.needs.water = 40;
    const before = life.status.needs.toilet;
    go(0.1);
    expect(life.target?.action).toBe('drink');
    life.use();
    go(6);
    expect(life.action).toBeNull();
    expect(life.status.needs.water).toBeGreaterThan(95);
    expect(life.status.needs.toilet).toBeLessThan(before - 15);
    expect(life.level(life['world'].get('bowl')!)).toBeLessThan(80);
  });
  it('an empty bowl is refilled after a meow', async () => {
    const { life, go, world, said } = await live([{ id: 'bowl', prefab: 'bowl.food', position: [0, 0, 0.35] }]);
    life['setLevel'](world.get('bowl')!, 0);
    life.use();
    expect(life.action).toBeNull();
    expect(said.at(-1)).toMatch(/empty/);
    life.meow();
    go(4);
    expect(life.level(world.get('bowl')!)).toBe(100);
  });
  it('needs no toilet when there is none, and has an accident at zero', async () => {
    const { life, go, world } = await live([]);
    expect(life.target).toBeNull();
    life.status.needs.toilet = 0.01;
    go(0.5);
    expect(world.get('puddle-1')).toBeDefined();
    expect(life.status.needs.toilet).toBeGreaterThan(50);
    go(LIFE.accident.puddleSeconds + 1);
    expect(world.get('puddle-1')).toBeUndefined();
  });
  it('uses the litter box and walks away', async () => {
    const { life, go, cat } = await live([{ id: 'box', prefab: 'litter-box', position: [0, 0, 0.38] }]);
    life.status.needs.toilet = 20;
    go(0.1);
    expect(life.target?.action).toBe('toilet');
    life.use();
    go(6);
    expect(life.action).toBeNull();
    expect(life.status.needs.toilet).toBeGreaterThan(95);
    go(1, { moveZ: 1 });
    expect(cat.feet.z).toBeGreaterThan(1);
  });
  it('sleeps on the bed until rested, then it is morning', async () => {
    const { life, put, go, world } = await live([
      { id: 'bed', prefab: 'bed.double', position: [0, 0, 0] },
      { id: 'bowl', prefab: 'bowl.food', position: [4, 0, 0] },
    ]);
    put(0, 0.6, 0.4);
    life['setLevel'](world.get('bowl')!, 5);
    life.status.needs.energy = 10;
    life.use();
    expect(life.asleep).toBe(true);
    go(12);
    expect(life.asleep).toBe(false);
    expect(life.status.needs.energy).toBeGreaterThan(98);
    expect(life.level(world.get('bowl')!)).toBe(100);
  });
});

describe('items in the world', () => {
  it('picks up, stashes, takes out and drops', async () => {
    const { life, go, world } = await live([{ id: 'm', prefab: 'toy-mouse', position: [0, 0, 0.35] }]);
    go(0.1);
    life.pickOrDrop();
    expect(world.get('m')).toBeUndefined();
    life.stash();
    expect(life.inventory.mouth).toBeNull();
    life.take(0);
    life.pickOrDrop();
    go(0.5);
    const at = world.get('m')!.body.translation();
    expect(at.y).toBeLessThan(0.1);
    expect(Math.hypot(at.x, at.z)).toBeLessThan(0.7);
  });
  it('never drops an item through a wall', async () => {
    const wall = { id: 'w', type: 'wall', from: [-3, 0.4], to: [3, 0.4], height: 2, material: 'plaster.white' } as const;
    const { life, go, world } = await live(null, sceneWith([], [{ ...wall, from: [-3, 0.4], to: [3, 0.4] }]));
    life.inventory.hold({ id: 'x', prefab: 'treat' });
    life.drop();
    go(0.5);
    expect(world.get('x')!.body.translation().z).toBeLessThan(0.35);
  });
  it('a swat pushes toys, and a vase breaks when it falls off a table', async () => {
    const { life, go, put, world, broken } = await live([
      { id: 't', prefab: 'table.wood', position: [0, 0, 0] },
      { id: 'v', prefab: 'vase.slim', position: [0, 0.81, 0.27] },
    ]);
    go(1);
    expect(broken).toEqual([]);
    put(0, 0.83, -0.05);
    life.swat();
    go(1.5);
    expect(broken).toEqual(['v']);
    expect(world.get('shard-1')).toBeDefined();
    life['morning']();
    expect(world.get('v')).toBeDefined();
    expect(world.get('shard-1')).toBeUndefined();
  });
});

describe('saving', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  };
  const objects: ObjectDef[] = [
    { id: 'm', prefab: 'toy-mouse', position: [0, 0, 0.35] },
    { id: 'yarn', prefab: 'ball.yarn', position: [2, 0, 2] },
    { id: 'bowl', prefab: 'bowl.food', position: [-3, 0, 0] },
    { id: 'snack', prefab: 'treat', position: [3, 0, 3] },
  ];
  it('brings back needs, items, bowls and moved objects', async () => {
    const a = await live(objects);
    a.life.pickOrDrop();
    a.life.stash();
    a.life.status.needs.food = 33;
    a.life['setLevel'](a.world.get('bowl')!, 40);
    a.world.move('yarn', [-1, 0, 5]);
    a.world.remove('snack');
    a.life.inventory.hold({ id: 'snack', prefab: 'treat' });
    a.life.useItem();
    const save = new Save(memory(), 'home');
    save.write({ cat: { at: [0, 0, 0], heading: 0 }, life: a.life.save() });

    // The same scene, with one object that did not exist when the game was saved.
    const b = await live([...objects, { id: 'new', prefab: 'feather', position: [1, 0, 1] }]);
    b.life.load(save.read()!.life);
    expect(b.world.get('m')).toBeUndefined();
    expect(b.world.get('snack')).toBeUndefined();
    expect(b.world.get('new')).toBeDefined();
    expect(b.life.inventory.pouch[0]!.id).toBe('m');
    expect(b.life.status.needs.food).toBeCloseTo(33 + ITEMS.treat!.use!.needs!.food!);
    expect(b.life.level(b.world.get('bowl')!)).toBeCloseTo(40);
    expect(b.world.get('yarn')!.body.translation().z).toBeCloseTo(5);
  });
  it('ignores a damaged save', () => {
    const store = memory();
    store.setItem('house-cat.save.home', '{oops');
    expect(new Save(store, 'home').read()).toBeNull();
    store.setItem('house-cat.save.home', '{"version":0}');
    expect(new Save(store, 'home').read()).toBeNull();
  });
});
