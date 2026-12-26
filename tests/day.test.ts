import { describe, expect, it } from 'vitest';
import { isNight, partOf } from '../src/config/life';
import { greetings } from '../src/config/people';
import { DAY } from '../src/config/day';
import { TUNING } from '../src/config/tuning';
import { EventBus } from '../src/engine/EventBus';
import { People } from '../src/npc/People';
import { plansAt } from '../src/npc/Plans';
import { Ways } from '../src/npc/Ways';
import type { ObjectDef, SceneFile } from '../src/scene/schema';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { Clock, sunAt } from '../src/systems/Clock';
import { Status } from '../src/systems/Status';
import { NO_INTENT } from '../src/player/CatController';
import { sceneWith, setup, scenes } from './helpers';

const home = scenes.home!;

async function town(hour: number, scene: SceneFile = home) {
  const base = await setup(scene);
  const { physics, world, cat } = base;
  cat.teleport(4.4, 0.05, 5.4, 0);
  const events = new EventBus<LifeEvents>();
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  const clock = new Clock(hour);
  life.hour = () => clock.hour;
  return { ...base, life, clock, people: new People(physics, world, cat, life, events, clock) };
}

describe('the clock', () => {
  it('goes round once in the given time', () => {
    const clock = new Clock(10.5);
    expect(clock.text).toBe('10:30');
    clock.advance(DAY.minutes * 60);
    expect([clock.text, clock.day]).toEqual(['10:30', 1]);
    clock.set(NaN);
    clock.set(-3);
    expect(clock.day).toBe(1);
  });
  it('has the sun high at noon and below the ground at night', () => {
    expect(sunAt(13).height).toBeCloseTo(DAY.noonHeight);
    expect(Math.abs(sunAt(DAY.sunrise).height)).toBeLessThan(0.01);
    expect(Math.abs(sunAt(DAY.sunset).height)).toBeLessThan(0.01);
    expect(sunAt(1).height).toBeLessThan(-40);
  });
});

describe('the paths', () => {
  it('lead from everywhere to everywhere', () => {
    const ways = new Ways(home.ways, home.spots);
    for (const { id, stroll } of home.spots!) {
      for (const goal of stroll ?? [`@${id}`]) expect(ways.route({ x: 24, z: 8.6 }, goal).length, goal).toBeGreaterThan(0);
    }
  });
});

describe('the days of the people', () => {
  it('never put two in one place, and everyone sleeps at home', () => {
    const spots = new Map(home.spots!.map((s) => [s.id, s]));
    for (let t = 0; t < 24 * 14; t += 0.25) {
      const plans = plansAt(home.people!, spots, t);
      expect(plans.size).toBe(home.people!.length);
      const seats = [...plans.values()].filter((s) => !s.stroll && s.pose !== 'inside').map((s) => s.id);
      expect(new Set(seats).size, `${t}: ${seats}`).toBe(seats.length);
      if (t % 24 >= 2 && t % 24 < 5) expect(seats).toEqual([]);
    }
  });
  it('take everyone where they want to go, on foot, without walking through things', async () => {
    // The day runs in a world without its thousands of small parts; the steps are then checked in the full one.
    const { physics, clock, people } = await town(4.5, { ...home, objects: [] });
    const full = await setup(home);
    const steps: { name: string; x: number; y: number; z: number }[] = [];
    const dt = 1 / 20;
    physics.world.timestep = dt;
    const late = new Map<string, number>();
    const visited = new Map(people.list.map((p) => [p, new Set<string>()]));
    const hits = new Set<string>();
    for (let i = 0; i < (DAY.minutes * 60) / dt; i++) {
      clock.advance(dt);
      physics.step();
      people.simulate(dt);
      for (const p of people.list) {
        const { name } = p.who;
        const there = p.spot === p.wish!.id;
        if (there) visited.get(p)!.add(p.spot);
        const waited = there ? 0 : (late.get(name) ?? 0) + dt;
        late.set(name, waited);
        if (waited > 260) throw new Error(`${name} never gets to ${p.wish!.id} (${clock.text})`);
        if (i % 6 === 0 && p.stance === 'walk') steps.push({ name, x: p.position.x, y: p.position.y + 1.05, z: p.position.z });
      }
    }
    for (const { name, ...at } of steps) {
      full.physics.world.collidersWithAabbIntersectingAabb(at, { x: 0.12, y: 0.7, z: 0.12 }, (c) => {
        const id = full.world.entityOf(c)?.id ?? '?';
        if (!id.startsWith('person-')) hits.add(`${name}: ${id} at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`);
        return true;
      });
    }
    expect(steps.length).toBeGreaterThan(5000);
    expect([...hits]).toEqual([]);
    for (const [p, spots] of visited) expect(spots.size, p.who.name).toBeGreaterThanOrEqual(3);
  }, 60_000);
  it('leave a cat in peace that has taken their seat', async () => {
    const { cat, clock, people, physics } = await town(8.9);
    const walter = people.list.find((p) => p.def.person === 'walter')!;
    clock.set(7);
    people.settle();
    expect(walter.inside).toBe(true);
    const seat = home.spots!.find((s) => s.id === 'cafe-sofa')!.position!;
    cat.teleport(seat[0], 0.5, seat[2], 0);
    clock.set(9);
    people.settle();
    for (let i = 0; i < 120; i++) {
      physics.step();
      people.simulate(TUNING.step);
    }
    expect(walter.pose).toBe('stand');
    cat.teleport(4.4, 0.05, 5.4, 0);
    for (let i = 0; i < 180; i++) {
      physics.step();
      people.simulate(TUNING.step);
    }
    expect([walter.pose, walter.spot]).toEqual(['sit', 'cafe-sofa']);
  });
  it('have words that fit the hour', () => {
    expect(greetings(8).join()).toContain('morning');
    expect(greetings(19).join()).toContain('evening');
    expect(greetings(23).join()).toContain('late');
  });
});

describe('the cat through the day', () => {
  it('tires faster at night than at dusk, and not at all when relaxed', () => {
    const tired = (hour: number, relaxed = false) => {
      const status = new Status();
      status.relaxed = relaxed;
      for (let i = 0; i < 60; i++) status.update(1, { running: false, asleep: false, pace: partOf(hour).pace });
      return 85 - status.needs.energy;
    };
    expect(tired(23)).toBeGreaterThan(tired(10) * 1.8);
    expect(tired(19)).toBeLessThan(tired(10));
    expect(tired(23, true)).toBe(0);
  });
  it('is lively at dawn and sleepy at night', async () => {
    const { life, clock } = await town(5.4, sceneWith());
    expect(life.sleepy).toBe(1);
    life.simulate(TUNING.step);
    clock.set(5.6);
    life.simulate(TUNING.step);
    expect(life.sleepy).toBe(0);
    expect(life.status.conditions.has('zoomies')).toBe(true);
  });
  it('sleeps through the night and wakes in the morning', async () => {
    const bed: ObjectDef = { id: 'bed', prefab: 'bed.double', position: [0, 0, 0] };
    const { cat, life, clock, physics, world } = await town(23, sceneWith([bed]));
    cat.teleport(0, 0.6, 0.4, 0);
    const step = () => {
      world.beforeStep();
      if (life.action) cat.settle(TUNING.step, life.action.stand, life.action.heading);
      else cat.step(TUNING.step, NO_INTENT);
      physics.step();
      life.simulate(TUNING.step);
    };
    for (let i = 0; i < 20; i++) step();
    expect(life.target?.action).toBe('sleep');
    life.use();
    for (let i = 0; i < 60 * 30; i++) step();
    expect(life.asleep).toBe(true);
    expect(isNight(clock.hour)).toBe(true);
    clock.set(30);
    for (let i = 0; i < 10; i++) step();
    expect(life.asleep).toBe(false);
  });
});
