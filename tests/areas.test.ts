import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/config/tuning';
import { createMaterials, createPrefabs, loadScene, sceneIds } from '../src/content';
import { EventBus } from '../src/engine/EventBus';
import { Physics } from '../src/engine/Physics';
import { People } from '../src/npc/People';
import { Ways } from '../src/npc/Ways';
import { CatController, NO_INTENT } from '../src/player/CatController';
import { Level, REACH, boundsOf } from '../src/scene/Areas';
import type { SceneFile } from '../src/scene/schema';
import { World } from '../src/scene/World';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { scenes, setup } from './helpers';

const town = await loadScene('home');
const library = await loadScene('library');

/** A game in which areas come and go, as in the browser. */
async function visit(scene: SceneFile, x: number, z: number, y = 0.05) {
  const physics = await Physics.create(TUNING.cat.gravity, TUNING.step);
  const world = new World(physics, createPrefabs(), createMaterials());
  world.load(scene, false);
  world.arrive(x, z);
  const cat = new CatController(physics);
  cat.teleport(x, y, z, 0);
  const life = new CatLife(physics, world, cat, { hold: () => {} }, new EventBus<LifeEvents>());
  const step = (moveX = 0, moveZ = 0) => {
    expect(world.attend(cat.feet.x, cat.feet.z)).toBe(true);
    world.tend(cat.feet.x, cat.feet.z);
    world.beforeStep();
    cat.step(TUNING.step, { ...NO_INTENT, moveX, moveZ, run: true });
    physics.step();
    life.simulate(TUNING.step);
  };
  return { physics, world, cat, life, step };
}
const settle = (world: World, x: number, z: number) => {
  while (!world.tend(x, z, 1000));
};

describe('areas', () => {
  it('are solid near the cat, only seen further off, and gone beyond', async () => {
    const { world, physics } = await visit(town, 4.4, 5.4);
    const { levels } = world;
    expect(levels['brick-house']).toBe(Level.solid);
    expect(levels.park).toBe(Level.detailed);
    expect(levels['rose-cottage']).toBe(Level.seen);
    for (const area of town.areas!) {
      const [x0, z0, x1, z1] = boundsOf(area);
      const far = Math.hypot(Math.max(x0 - 4.4, 0, 4.4 - x1), Math.max(z0 - 5.4, 0, 5.4 - z1));
      if (far < REACH.solid) expect(levels[area.id], area.id).toBe(Level.solid);
    }
    const whole = await setup(scenes.home);
    expect(physics.world.colliders.len()).toBeLessThan(whole.physics.world.colliders.len() * 0.6);
  });

  it('come and go without leaving anything behind', async () => {
    const { world, physics } = await visit(town, 4.4, 5.4);
    settle(world, 4.4, 5.4);
    const count = () => [physics.world.bodies.len(), physics.world.colliders.len(), world.root.children.length, [...world.all()].length];
    const before = count();
    for (const [x, z] of [[-100, 5], [60, 8], [400, 400], [4.4, 5.4]] as const) settle(world, x, z);
    expect(count()).toEqual(before);
  });

  it('are all there again in the end, exactly as in the files', async () => {
    const { world } = await visit(town, 4.4, 5.4);
    for (const area of town.areas!) {
      const [x0, z0, x1, z1] = boundsOf(area);
      settle(world, (x0 + x1) / 2, (z0 + z1) / 2);
      for (const { id } of [...area.structures, ...area.objects]) expect(world.get(id), id).toBeDefined();
    }
  });

  it('hold the cat all the way down the street at a run', async () => {
    const { cat, step, world } = await visit(town, 60, 23.5);
    let lowest = Infinity;
    for (let i = 0; i < 60 * 60 && cat.feet.x > -100; i++) {
      // Past the lamps and trees, as a player would.
      step(-1, Math.sign(23.5 - cat.feet.z) * 0.4);
      lowest = Math.min(lowest, cat.feet.y);
    }
    expect(cat.feet.x).toBeLessThan(-85);
    expect(lowest).toBeGreaterThan(-0.3);
    expect(world.levels['brick-house']).toBeLessThan(Level.solid);
  }, 60_000);

  it('keep loose things where they are while the cat is away', async () => {
    const { world, physics, life } = await visit(town, 4.4, 5.4);
    for (let i = 0; i < 60; i++) physics.step();
    const at = (id: string) => ({ ...world.get(id)!.body.translation() });
    const [vase, yarn] = [at('vase-1'), at('yarn')];
    life.fill('food', 30);
    settle(world, -100, 5);
    for (let i = 0; i < 60; i++) {
      physics.step();
      world.tend(-100, 5);
    }
    expect(world.get('sideboard')).toBeUndefined();
    expect(at('vase-1').y).toBeCloseTo(vase.y, 3);
    settle(world, 4.4, 5.4);
    for (let i = 0; i < 90; i++) {
      physics.step();
      world.tend(4.4, 5.4);
    }
    expect(at('vase-1').y).toBeCloseTo(vase.y, 1);
    expect(Math.hypot(at('yarn').x - yarn.x, at('yarn').z - yarn.z)).toBeLessThan(0.1);
    expect(life.level(world.get('food')!)).toBe(30);
  });

  it('keep the words on their signs', async () => {
    const { world } = await visit(town, 4.4, 5.4);
    settle(world, 400, 400);
    expect(world.get('rose-cottage-plate')).toBeUndefined();
    expect(() => world.write('rose-cottage-plate', 'Miso')).not.toThrow();
  });
});

describe('doors', () => {
  it('lead to a door in another scene and back, with room to come out', async () => {
    let doors = 0;
    for (const id of sceneIds) {
      const scene = await loadScene(id);
      for (const door of scene.doors ?? []) {
        doors++;
        expect(sceneIds).toContain(door.to);
        const back = (await loadScene(door.to)).doors?.find((d) => d.id === door.door);
        expect(back, `${id}: ${door.id}`).toBeDefined();
        expect([back!.to, back!.door]).toEqual([id, door.id]);
        // A cat can stand where it comes out, and get in from there.
        const [x, y, z] = door.position;
        const { world, cat, run } = await setup(scenes[id]);
        cat.teleport(x, y, z);
        run(0.5);
        expect(cat.grounded).toBe(true);
        expect(Math.hypot(cat.feet.x - x, cat.feet.z - z)).toBeLessThan(0.1);
        const [x0, z0, x1, z1] = door.area;
        const [dx, dz] = [(x0 + x1) / 2 - x, (z0 + z1) / 2 - z];
        const far = Math.hypot(dx, dz);
        let entered = false;
        run(2.5, { moveX: dx / far, moveZ: dz / far }, () => (entered ||= world.doorAt(cat.feet.x, cat.feet.y, cat.feet.z)?.id === door.id));
        expect(entered, `${id}: walking into ${door.id}`).toBe(true);
      }
    }
    expect(doors).toBeGreaterThanOrEqual(2);
  });

  it('let the cat take things along, and leave the other scene as it was', async () => {
    const { world, cat, life } = await visit(town, 4.4, 5.4);
    const people = new People(world['physics'], world, cat, life, new EventBus<LifeEvents>());
    people.list.find((p) => p.def.person === 'ines')!.like(50);
    people.list.forEach((p) => (p.met = p.def.person === 'ines' || p.def.person === 'theo'));
    const fond = people.save();
    const go = (scene: SceneFile, left: Parameters<CatLife['enter']>[0], [x, z]: [number, number]) => {
      world.load(scene, false);
      life.enter(left);
      people.enter();
      world.arrive(x, z);
      cat.teleport(x, 0.05, z);
    };
    life.status.needs.food = 42;
    life.fill('food', 20);
    life.inventory.hold({ id: 'yarn', prefab: 'ball.yarn' });
    world.remove('yarn');
    const homeLeft = life.saveWorld();

    go(library, null, [6, 1.2]);
    expect(world.get('fridge')).toBeUndefined();
    expect(life.status.needs.food).toBe(42);
    expect(people.list.map((p) => p.def.person).sort()).toEqual(['greta', 'ines']);
    expect(people.save()).toEqual(fond);
    life.drop();
    expect(world.get('yarn')).toBeDefined();
    const libraryLeft = life.saveWorld();

    go(town, homeLeft, [60.75, 29.4]);
    expect(world.get('yarn')).toBeUndefined(); // it lies in the library now
    expect(life.level(world.get('food')!)).toBe(20);
    expect(people.save()).toEqual(fond);
    // Also after coming and going once more.
    const again = life.saveWorld();
    go(library, libraryLeft, [6, 1.2]);
    expect(world.get('yarn')).toBeDefined();
    go(town, again, [60.75, 29.4]);
    expect(world.get('yarn')).toBeUndefined();
  });

  it('lead to things with names of their own', async () => {
    const prefabs = createPrefabs();
    const seen = new Map<string, string>();
    for (const id of sceneIds.filter((s) => !s.startsWith('test-'))) {
      for (const o of scenes[id]!.objects) {
        if (prefabs.get(o.prefab).body !== 'dynamic') continue;
        expect(seen.get(o.id), `"${o.id}" is in ${id} too`).toBeUndefined();
        seen.set(o.id, id);
      }
    }
  });
});

it.each(sceneIds.filter((id) => scenes[id]!.ways?.links.length))('the paths in %s are free of obstacles', async (id) => {
  const scene = scenes[id]!;
  const { world, physics } = await setup(scene);
  const ways = new Ways(scene.ways, scene.spots);
  const hits = new Set<string>();
  for (const [a, b] of ways.lines()) {
    const [p, q] = [ways.at(a)!, ways.at(b)!];
    const steps = Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / 0.12) || 1;
    for (let i = 0; i <= steps; i++) {
      const at = { x: p.x + ((q.x - p.x) * i) / steps, y: 1.05, z: p.z + ((q.z - p.z) * i) / steps };
      physics.world.collidersWithAabbIntersectingAabb(at, { x: 0.18, y: 0.7, z: 0.18 }, (c) => {
        hits.add(`${a} to ${b}: ${world.entityOf(c)?.id}`);
        return true;
      });
    }
  }
  expect([...hits]).toEqual([]);
});
