import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAR_LOOKS, DRIVE } from '../src/config/traffic';
import { TUNING } from '../src/config/tuning';
import { EventBus } from '../src/engine/EventBus';
import { Layer, RAPIER, seeing } from '../src/engine/Physics';
import type { Car } from '../src/npc/Car';
import { People } from '../src/npc/People';
import { Route } from '../src/npc/Route';
import { Traffic } from '../src/npc/Traffic';
import { NO_INTENT, type CatIntent } from '../src/player/CatController';
import type { SceneFile } from '../src/scene/schema';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { Clock } from '../src/systems/Clock';
import { scenes, sceneWith, setup } from './helpers';

const town = scenes.home!;
const STEP = TUNING.step;
/** A straight road from west to east, with a zebra crossing at x = 0. */
const road = (): SceneFile => ({
  ...sceneWith(), structures: [{ id: 'ground', type: 'slab', area: [-60, -10, 60, 10], top: 0, material: 'asphalt' }],
  zones: [{ id: 'street', type: 'outdoor', area: [-60, -10, 60, 10] }],
  traffic: { ground: 0, cars: [{ id: 'one', look: 'blue' }], routes: [{ id: 'on', points: [[-55, 0], [55, 0]] }], crossings: [[-1.4, -3.5, 1.4, 3.5]] },
});

async function drive(scene: SceneFile, hour = 11) {
  const base = await setup(scene);
  const { physics, world, cat } = base;
  const events = new EventBus<LifeEvents>();
  const seen: string[] = [];
  events.on('say', ({ text }) => seen.push(text));
  events.on('car:hit', () => seen.push('hit'));
  events.on('car:hoot', () => seen.push('hoot'));
  const clock = new Clock(hour);
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  const people = new People(physics, world, cat, life, events, clock);
  people.settle();
  const traffic = new Traffic(physics, world, cat, life, people, events, () => clock.hour);
  const step = (intent: Partial<CatIntent> = {}) => {
    world.beforeStep();
    if (life.action) cat.settle(STEP, life.action.stand, life.action.heading);
    else {
      traffic.makeRoom();
      cat.step(STEP, { ...NO_INTENT, ...(life.faint ? {} : intent) });
    }
    physics.step();
    life.simulate(STEP);
    people.simulate(STEP);
    traffic.simulate(STEP);
    clock.advance(STEP);
  };
  const put = (x: number, z: number, y = 0.05) => cat.teleport(x, y, z, 0);
  /** Has the first car come along the road from so far away. */
  const come = (from: number) => Object.assign(traffic.list[0]!, { along: 55 + from, speed: DRIVE.speed, wait: 0, route: 0, stopAt: Infinity });
  const go = (seconds: number, each?: () => void, intent: Partial<CatIntent> = {}) => {
    for (let i = 0; i < seconds / STEP; i++) { step(intent); each?.(); }
  };
  return { ...base, life, people, traffic, clock, step, go, put, come, seen };
}

describe('the ways of the cars', () => {
  it('have a file for every look', () => {
    for (const { look } of town.traffic!.cars) expect(existsSync(`public/assets/cars/${look}.glb`) && look in CAR_LOOKS, look).toBe(true);
  });

  it('are free of kerbs, parked cars and everything else', async () => {
    const { physics, world } = await setup(town);
    const { routes, ground } = town.traffic!;
    const bad = new Set<string>();
    const [w, l] = [0, 1].map((i) => Math.max(...Object.values(CAR_LOOKS).map((c) => c.half[i]!))) as [number, number];
    for (const { id, points } of routes) {
      const route = new Route(points);
      for (let s = 2; s < route.length - 2; s += 0.5) {
        const { x, z, heading } = route.place(s);
        const turn = { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) };
        physics.world.intersectionsWithShape({ x, y: ground + 1.05, z }, turn, new RAPIER.Cuboid(w + 0.05, 1, l + 0.05), (c) => {
          const what = world.entityOf(c)?.id;
          if (what && !what.startsWith('road-end')) bad.add(`${id} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${what}`);
          return true;
        }, undefined, seeing(Layer.structure | Layer.furniture));
      }
    }
    expect([...bad].slice(0, 12)).toEqual([]);
  });

  it('end where a cat cannot follow', async () => {
    const { cat, go, put, life } = await drive({ ...town, traffic: undefined, people: [] });
    life.status.relaxed = true;
    for (const [x, z, moveX, moveZ] of [[69, 23, 1, 0], [-115, 24, -1, 0], [30, -21, 0, -1], [-84, 44, 0, 1]] as const) {
      put(x, z);
      go(2.5, undefined, { moveX, moveZ, run: true });
      expect(cat.feet.x < 70.6 && cat.feet.x > -117.4 && cat.feet.z > -23.2 && cat.feet.z < 45.6, `${x}, ${z}`).toBe(true);
    }
  });
});

describe('traffic', () => {
  const corners = (c: Car) => [-1, 0, 1].flatMap((a) => [-1, 1].map((s) => {
    const [l, f] = [s * c.look.half[0], a * c.look.half[1]];
    return { x: c.x + l * Math.cos(c.heading) + f * Math.sin(c.heading), z: c.z - l * Math.sin(c.heading) + f * Math.cos(c.heading) };
  }));
  const within = (c: Car, p: { x: number; z: number }, margin = 0) => {
    const { left, ahead } = c.seen(p.x, p.z);
    return Math.abs(left) < c.look.half[0] + margin && Math.abs(ahead) < c.look.half[1] + margin;
  };

  it('flows for minutes on end, without touching anyone or each other', { timeout: 60000 }, async () => {
    for (const hour of [8, 12.5]) {
      const { traffic, people, go, put, life } = await drive({ ...town, structures: town.structures.filter((s) => s.type === 'slab'), objects: [] }, hour);
      life.status.relaxed = true;
      put(47, 6);
      const still = new Map<Car, number>();
      const trips = new Map<Car, number>();
      let ticks = 0;
      go(150, () => {
        if (ticks++ % 6) return;
        for (const car of traffic.list) {
          if (car.away) { still.set(car, 0); trips.set(car, 1); continue; }
          still.set(car, car.speed < 0.05 ? (still.get(car) ?? 0) + 0.1 : 0);
          expect(still.get(car), `${car.def.id} stands at ${car.x.toFixed(1)}, ${car.z.toFixed(1)}`).toBeLessThan(60);
          for (const other of traffic.list) {
            if (other !== car && !other.away && corners(other).some((p) => within(car, p))) throw new Error(`${car.def.id} in ${other.def.id} at ${car.x.toFixed(1)}, ${car.z.toFixed(1)} (${ticks / 60} s)`);
          }
          for (const p of people.list) {
            if (!p.inside && car.speed > 0.3 && within(car, p.position, 0.15)) throw new Error(`${car.def.id} runs into ${p.def.id} at ${car.x.toFixed(1)}, ${car.z.toFixed(1)} (${ticks / 60} s)`);
          }
        }
      });
      expect(trips.size).toBeGreaterThan(3);
    }
  });

  it('runs over a cat that sits in the road: it flies aside, faints, and nobody drives over it', async () => {
    const { traffic, life, cat, go, put, come, seen } = await drive(road());
    const car = traffic.list[0]!;
    put(20, 0.2);
    come(0);
    life.inventory.hold({ id: 'yarn', prefab: 'ball.yarn' });
    let highest = 0;
    go(8, () => { highest = Math.max(highest, cat.feet.y); });
    expect(seen).toContain('hit');
    expect(seen).toContain('hoot');
    expect(life.faint?.harm).toBe('car');
    expect(life.inventory.mouth).toBeNull();
    expect(highest).toBeGreaterThan(0.2);
    expect(cat.feet.y).toBeLessThan(0.05);
    expect(seen.filter((s) => s === 'hit')).toHaveLength(1);
    expect(within(car, cat.feet, 0.05)).toBe(false);
  });

  it('stops for a cat on a zebra crossing, wherever that sits on it', async () => {
    for (const z of [-3, -1, 0, 1.5, 3]) {
      const { traffic, life, go, put, come, seen } = await drive(road());
      put(0, z);
      come(-30);
      go(9);
      expect(seen, `${z}`).not.toContain('hit');
      expect(life.faint).toBeNull();
      expect(traffic.list[0]!.speed).toBe(0);
      expect(traffic.list[0]!.x).toBeLessThan(-2.5);
      put(0, 9);
      go(5);
      expect(traffic.list[0]!.x).toBeGreaterThan(3);
    }
  });

  it('misses a cat that crosses in time, and only bumps one that runs into its side', async () => {
    const { life, cat, traffic, go, put, come, seen } = await drive(road());
    put(20, -2.5);
    come(-10);
    go(2, undefined, { moveZ: 1, run: true });
    expect(seen).not.toContain('hit');
    // Straight at the doors.
    put(20, 2.4);
    come(18);
    let bumped = 0;
    go(0.7, () => {
      if (within(traffic.list[0]!, cat.feet, 0.16)) bumped++;
      expect(within(traffic.list[0]!, cat.feet, -0.02)).toBe(false);
    }, { moveZ: -1, run: true });
    expect(bumped).toBeGreaterThan(3);
    expect(seen).not.toContain('hit');
    expect(life.status.health).toBe(100);
  });

  it('does not harm a relaxed cat', async () => {
    const { life, go, put, come, seen } = await drive(road());
    life.status.relaxed = true;
    put(20, 0.2);
    come(0);
    go(6);
    expect(life.status.health).toBe(100);
    expect(seen).toContain('That was close! The car just missed you.');
  });

  it('waits while a cat is on the roof', async () => {
    const { traffic, go, put, come, seen, cat } = await drive(road());
    const car = traffic.list[0]!;
    put(0, 0);
    come(-20);
    go(6);
    expect(car.speed).toBe(0);
    put(car.x - 0.3, 0, car.look.roof + 0.05);
    const { x } = car;
    go(5);
    expect(car.x).toBeCloseTo(x, 1);
    expect(cat.feet.y).toBeGreaterThan(car.look.roof - 0.1);
    expect(seen).toContain('hoot');
    put(20, 8);
    go(3);
    expect(car.x).toBeGreaterThan(x + 3);
  });
});
