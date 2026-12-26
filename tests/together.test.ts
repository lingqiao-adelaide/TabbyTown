import { describe, expect, it } from 'vitest';
import { COATS } from '../src/config/coats';
import { TUNING } from '../src/config/tuning';
import { Layer } from '../src/engine/Physics';
import type { Line } from '../src/net/Connection';
import { MAX_PLAYERS, type FromServer, type ToServer } from '../src/net/protocol';
import { Together } from '../src/net/Together';
import { StandInCat } from '../src/player/StandInCat';
import type { PlayMode } from '../src/modes/PlayMode';
import { EventBus } from '../src/engine/EventBus';
import { CatLife, type LifeEvents, type WorldSave } from '../src/systems/CatLife';
import { Clock } from '../src/systems/Clock';
import { Dogs } from '../src/npc/Dogs';
import { Traffic } from '../src/npc/Traffic';
import { People } from '../src/npc/People';
import { NO_INTENT, type CatIntent } from '../src/player/CatController';
import * as THREE from 'three';
import { Rooms } from '../server/rooms';
import type { SceneFile } from '../src/scene/schema';
import { DOOR, yardScene } from './dogyard';
import { sceneWith, setup, scenes } from './helpers';

const clock = { now: 1000 };

function lineTo(rooms: Rooms): Line {
  const line: Line = { send: () => {}, close: () => {}, onMessage: null, onClose: null };
  const visitor = rooms.visit((text) => line.onMessage?.(JSON.parse(text) as FromServer));
  line.send = (message: ToServer) => visitor.receive(JSON.stringify(message));
  line.close = () => visitor.leave();
  return line;
}

/** One player's whole game, without a picture. */
async function player(scene: unknown) {
  const { physics, world, cat } = await setup(scene);
  const events = new EventBus<LifeEvents>();
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  const time = new Clock(world.environment.startHour);
  const people = new People(physics, world, cat, life, events, time);
  const dogs = new Dogs(physics, world, cat, life, events);
  const traffic = new Traffic(physics, world, cat, life, people, events, () => time.hour);
  const mode = { cat, life, people, dogs, traffic, rubbish: { leads: () => true }, clock: time, pose: { company: 1 } } as unknown as PlayMode;
  const worlds = new Map<string, WorldSave>();
  const together = new Together(mode, world, physics, async () => new StandInCat(), worlds, () => clock.now);
  const intent: Partial<CatIntent> = {};
  const step = () => {
    world.beforeStep();
    together.before();
    if (life.action) cat.settle(TUNING.step, life.action.stand, life.action.heading);
    else {
      dogs.makeRoom();
      traffic.makeRoom();
      cat.step(TUNING.step, { ...NO_INTENT, ...intent });
    }
    physics.step();
    life.simulate(TUNING.step);
    people.simulate(TUNING.step);
    dogs.simulate(TUNING.step);
    traffic.simulate(TUNING.step);
    together.after(TUNING.step);
    world.interpolate(1);
    together.render(TUNING.step, new THREE.Vector3());
  };
  const at = (id: string) => world.get(id)?.body.translation();
  return { physics, world, cat, life, people, dogs, traffic, time, together, worlds, intent, step, at };
}
/** Takes a player to another scene, as the game does. */
async function travel(p: Someone, id: string, scene: SceneFile, before?: () => void) {
  const left = p.life.saveWorld();
  p.worlds.set(p.together.scene, left);
  p.together.leave(left);
  before?.();
  p.world.load(scene);
  p.life.enter(p.worlds.get(id) ?? null);
  p.people.enter();
  p.dogs.enter();
  p.traffic.enter();
  await p.together.arrive(id);
  p.cat.teleport(0, 0.02, 0, 0);
}
type Someone = Awaited<ReturnType<typeof player>>;

const go = (seconds: number, ...all: Someone[]) => {
  for (let i = 0; i < Math.round(seconds / TUNING.step); i++) {
    clock.now += TUNING.step * 1000;
    all.forEach((p) => p.step());
  }
};

async function pair(scene: unknown, before?: (host: Someone) => void) {
  const rooms = new Rooms();
  const [host, guest] = [await player(scene), await player(scene)];
  expect(await host.together.enter(lineTo(rooms), 'home', null, { name: 'Miso', coat: 'black', home: 0 })).toBeUndefined();
  before?.(host);
  const code = host.together.room!.code;
  expect(await guest.together.enter(lineTo(rooms), 'home', code.toLowerCase(), { name: 'Pip', coat: 'white', home: 0 })).toBeUndefined();
  await new Promise((resolve) => setTimeout(resolve)); // the other cat's model
  return { rooms, host, guest, code };
}

describe('rooms', () => {
  it('refuses unknown and full rooms, and closes empty ones', async () => {
    const rooms = new Rooms();
    const heard: FromServer[] = [];
    const visit = () => rooms.visit((t) => heard.push(JSON.parse(t) as FromServer));
    const first = visit();
    first.receive(JSON.stringify({ t: 'create', name: '<b>x</b>'.repeat(9), coat: 'black' }));
    const joined = heard.at(-1) as Extract<FromServer, { t: 'joined' }>;
    expect(joined.room).toMatch(/^[A-Z]{5}$/);
    expect(joined.players[0]!.name.length).toBeLessThanOrEqual(16);
    visit().receive('{"t":"join","room":"????"}');
    expect(heard.at(-1)).toEqual({ t: 'error', why: 'no-room' });
    visit().receive('nonsense');
    expect(heard.at(-1)).toEqual({ t: 'error', why: 'bad' });
    const more = [1, 2, 3].map(visit);
    more.forEach((v) => v.receive(JSON.stringify({ t: 'join', room: joined.room, name: 'a', coat: '' })));
    visit().receive(JSON.stringify({ t: 'join', room: joined.room }));
    expect(heard.at(-1)).toEqual({ t: 'error', why: 'full' });
    [first, ...more].forEach((v) => v.leave());
    expect(rooms.count).toBe(0);
  });
});

describe('playing together', () => {
  it('shows each player the other cat, where it is and how it looks', async () => {
    const { host, guest } = await pair(sceneWith());
    guest.cat.teleport(5, 0.02, 3, 1);
    guest.intent.moveX = 1;
    go(1, host, guest);
    const [seen] = host.together.others.values();
    expect(seen!.player).toMatchObject({ name: 'Pip', coat: 'white' });
    expect(seen!.position.x).toBeGreaterThan(5.5);
    expect(Math.abs(seen!.position.x - guest.cat.feet.x)).toBeLessThan(0.4);
    expect([...guest.together.others.values()][0]!.player.name).toBe('Miso');
  });

  it('keeps cats out of each other, even when both insist', async () => {
    const { host, guest } = await pair(sceneWith());
    host.cat.teleport(-1, 0.02, 0, Math.PI / 2);
    guest.cat.teleport(1, 0.02, 0.01, -Math.PI / 2);
    host.intent.moveX = 1;
    guest.intent.moveX = -1;
    let nearest = Infinity;
    for (let i = 0; i < 180; i++) {
      go(TUNING.step, host, guest);
      if (i > 5) nearest = Math.min(nearest, Math.hypot(host.cat.feet.x - guest.cat.feet.x, host.cat.feet.z - guest.cat.feet.z));
    }
    expect(nearest).toBeGreaterThan(0.12);
    expect(host.cat.speed).toBeLessThan(3);
  });

  it('shares what is moved, taken, dropped, eaten and broken', async () => {
    const { host, guest } = await pair(sceneWith([
      { id: 'mouse', prefab: 'toy-mouse', position: [3, 0.05, 0.2] },
      { id: 'cup', prefab: 'cup', position: [-4, 2.4, 0] },
      { id: 'bowl', prefab: 'bowl.food', position: [0, 0, -3] },
    ]));
    guest.cat.teleport(3, 0.02, 0, 0);
    go(1, host, guest);
    expect(host.at('cup')).toBeUndefined(); // fell and broke
    expect(guest.at('cup')).toBeUndefined();
    const shards = (p: Someone) => [...p.world.all()].filter((e) => e.prefabId === 'shard').map((e) => e.id).sort();
    expect(shards(guest)).toEqual(shards(host));
    expect(shards(host).length).toBeGreaterThan(0);

    const was = host.at('mouse')!.z;
    guest.life.swat();
    go(3, host, guest);
    expect(host.at('mouse')!.z).toBeGreaterThan(was + 0.1);
    expect(Math.hypot(host.at('mouse')!.x - guest.at('mouse')!.x, host.at('mouse')!.z - guest.at('mouse')!.z)).toBeLessThan(0.02);

    const { x, z } = guest.at('mouse')!;
    guest.cat.teleport(x, 0.02, z - 0.2, 0);
    go(0.3, host, guest);
    guest.life.pickOrDrop();
    go(0.5, host, guest);
    expect(guest.life.inventory.mouth?.id).toBe('mouse');
    expect(host.at('mouse')).toBeUndefined();
    expect([...host.together.others.values()][0]!.latest!.mouth).toBe('toy-mouse');

    guest.life.fill('bowl', 20);
    go(0.5, host, guest);
    expect(host.life.fills.get('bowl')).toBeCloseTo(20);

    guest.together.close();
    go(0.5, host);
    expect(host.at('mouse')).toBeDefined(); // not lost with the guest
    expect(host.together.others.size).toBe(0);
  });

  it('gives newcomers the world as it is now', async () => {
    const { host, guest } = await pair(sceneWith([
      { id: 'mouse', prefab: 'toy-mouse', position: [3, 0.05, 0.2] },
      { id: 'cup', prefab: 'cup', position: [-4, 0.02, 0] },
    ]), (h) => {
      h.world.remove('cup');
      h.world.addObject({ id: 'extra', prefab: 'treat', position: [1, 0.05, 1] });
      h.world.move('mouse', [-2, 0.05, 0]);
    });
    expect(guest.at('cup')).toBeUndefined();
    expect(guest.at('extra')).toBeDefined();
    expect(guest.at('mouse')!.x).toBeCloseTo(-2);
    void host;
  });

  it('keeps people in the same place, busy with one cat at a time', async () => {
    const { host, guest } = await pair(scenes.home);
    const rosa = (p: Someone) => p.people.list.find((q) => q.def.person === 'rosa')!;
    const lena = (p: Someone) => p.people.list.find((q) => q.def.person === 'lena')!;
    guest.cat.teleport(24.6, 0.05, 27.95, 0);
    go(1, host, guest);
    expect(guest.life.target?.entity.id).toBe('person-rosa');
    guest.life.use();
    go(2, host, guest);
    expect([rosa(host).stroking, rosa(host).stance]).toEqual([true, 'crouch']);
    expect(rosa(host).friendship).toBe(0); // it is the guest's friend
    expect(rosa(guest).friendship).toBeGreaterThan(0);
    expect(host.people.company(rosa(host))).toBe([...host.together.others.values()][0]);
    host.cat.teleport(24.6, 0.05, 27.6, 0);
    go(1, host, guest);
    expect(host.life.target?.entity.id).not.toBe('person-rosa');
    const [a, b] = [lena(host).position, lena(guest).position];
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.4);
    expect(lena(guest).stance).toBe('walk');
  });

  it('gives every cat a home of its own', async () => {
    const { rooms, host, guest, code } = await pair(sceneWith());
    expect([host.together.me!.home, guest.together.me!.home]).toEqual([0, 1]); // both wished for 0
    guest.together.setLooks({ name: 'Pip', coat: 'white', home: 0 });
    expect(guest.together.me!.home).toBe(1); // taken: stays where it was
    guest.together.setLooks({ name: 'Pip', coat: 'white', home: 3 });
    expect([guest.together.me!.home, host.together.players[1]!.home]).toEqual([3, 3]);
    guest.together.close();
    const third = await player(sceneWith());
    const joined = third.together.enter(lineTo(rooms), 'home', code, { name: 'Bo', coat: '', home: 3 });
    expect(await joined).toBeUndefined();
    expect(third.together.me!.home).toBe(3); // free again
    const homes = scenes.home!.markers.filter((m) => m.type === 'home');
    expect(homes.length).toBe(MAX_PLAYERS);
  });

  it('has room for a cat at every starting place', async () => {
    const { world, physics, cat, run } = await setup(scenes.home);
    const starts = scenes.home!.markers.filter((m) => m.type === 'start' || m.type === 'home');
    expect(starts.length).toBeGreaterThan(3);
    for (const { name, position: [x, y, z] } of starts) {
      const touches = physics.touchesBox({ x, y: y + 0.2, z }, { x: 0.45, y: 0.26, z: 0.45 }, 0, Layer.structure | Layer.furniture | Layer.prop);
      cat.teleport(x, y, z);
      run(1);
      expect([name, touches, cat.grounded, cat.feet.y < 0.3]).toEqual([name, false, true, true]);
    }
    void world;
  });
});

it('every coat has valid colours', () => {
  for (const coat of Object.values(COATS)) {
    for (const colour of [...(coat.fur ?? []), ...(coat.marks ?? []), coat.eyes, coat.nose, coat.lids]) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
  }
});

describe('being in different places', () => {
  const yard = () => sceneWith([{ id: 'mouse', prefab: 'toy-mouse', position: [3, 0.05, 0.2] }, { id: 'bowl', prefab: 'bowl.food', position: [0, 0, -3] }]);
  const den = () => sceneWith([{ id: 'sock', prefab: 'sock', position: [2, 0.05, 0] }, { id: 'dish', prefab: 'bowl.food', position: [0, 0, -3] }]);
  const seen = (p: Someone) => [...p.together.others.values()][0]!;

  it('shows a cat only to those who are in the same scene', async () => {
    const { host, guest } = await pair(yard());
    go(0.5, host, guest);
    expect(seen(host).latest).not.toBeNull();
    await travel(guest, 'den', den());
    guest.cat.teleport(3, 0.02, 0.05, 0);
    go(1, host, guest);
    expect([seen(host).latest, seen(guest).latest]).toEqual([null, null]);
    expect(seen(host).view.root.visible).toBe(false);
    expect(host.together.players[1]!.scene).toBe('den');
    // What happens in one place does not happen in the other.
    guest.life.fill('dish', 10);
    host.life.fill('bowl', 40);
    guest.world.move('sock', [1, 0.05, 1]);
    go(1, host, guest);
    expect(host.at('sock')).toBeUndefined();
    expect(host.life.fills.has('dish')).toBe(false);
    expect(host.time.total).toBeCloseTo(guest.time.total, 1);
    await travel(guest, 'home', yard());
    expect(guest.life.fills.get('bowl')).toBeCloseTo(40);
    go(0.5, host, guest);
    expect(seen(host).latest).not.toBeNull();
    // The host now finds the den as the guest left it.
    await travel(host, 'den', den());
    expect(host.life.fills.get('dish')).toBeCloseTo(10);
    expect(host.at('sock')!.x).toBeCloseTo(1, 1);
  });

  it('lets a cat carry things from one place to another', async () => {
    const { host, guest } = await pair(yard());
    guest.cat.teleport(3, 0.02, 0, 0);
    go(0.3, host, guest);
    guest.life.pickOrDrop();
    go(0.5, host, guest);
    await travel(guest, 'den', den());
    expect(guest.life.inventory.mouth?.id).toBe('mouse');
    guest.life.drop();
    go(1, host, guest);
    expect([host.at('mouse'), guest.at('mouse') !== undefined]).toEqual([undefined, true]);
    await travel(host, 'den', den());
    expect(host.at('mouse')).toBeDefined();
    await travel(host, 'home', yard());
    expect(host.at('mouse')).toBeUndefined(); // still in the den
  });

  it('remembers a place whose last cat suddenly disappears', async () => {
    const { host, guest } = await pair(yard());
    await travel(guest, 'den', den());
    guest.life.fill('dish', 15);
    guest.life.inventory.hold({ id: 'feather-x', prefab: 'feather' });
    go(11, host, guest);
    guest.together.close();
    expect(host.life.inventory.den.map((i) => i.id)).toContain('feather-x');
    await travel(host, 'den', den());
    expect(host.life.fills.get('dish')).toBeCloseTo(15);
  });

  it('works when two cats come at once, and when the one who was asked leaves', async () => {
    const { host, guest } = await pair(yard());
    await Promise.all([travel(guest, 'den', den()), travel(host, 'den', den())]);
    go(0.5, host, guest);
    expect([seen(host).latest !== null, seen(guest).latest !== null]).toEqual([true, true]);
    guest.life.fill('dish', 22);
    go(0.5, host, guest);
    expect(host.life.fills.get('dish')).toBeCloseTo(22);
    // The host leaves while the guest is outside and on the way back.
    await travel(guest, 'home', yard());
    host.life.fill('dish', 33);
    go(0.3, host, guest);
    const back = travel(guest, 'den', den());
    await travel(host, 'home', yard());
    await back;
    expect(guest.life.fills.get('dish')).toBeCloseTo(33);
  });

  it('brings newcomers up to date about places where nobody is', async () => {
    const { rooms, host, guest, code } = await pair(yard());
    await travel(guest, 'den', den());
    guest.life.fill('dish', 12);
    host.life.fill('bowl', 50);
    await travel(guest, 'home', yard());
    await travel(host, 'den', den()); // the first player is elsewhere
    const third = await player(yard());
    expect(await third.together.enter(lineTo(rooms), 'home', code, { name: 'Bo', coat: '', home: 2 })).toBeUndefined();
    expect(third.life.fills.get('bowl')).toBeCloseTo(50);
    await travel(third, 'den', den());
    expect(third.life.fills.get('dish')).toBeCloseTo(12);
    await travel(guest, 'den', den());
    host.together.close();
    go(0.5, guest, third);
    guest.life.fill('dish', 70);
    go(0.5, guest, third);
    expect(third.life.fills.get('dish')).toBeCloseTo(70);
  });
});

describe('the time of day', () => {
  it('is the same for everyone, and so is where people are', async () => {
    const home = scenes.home!;
    const { host, guest } = await pair({ ...home, objects: [] }, (h) => {
      h.time.set(37.5); // the second day, after lunch
      h.people.settle();
    });
    go(1, host, guest);
    expect(guest.time.total).toBeCloseTo(host.time.total, 1);
    const places = (p: Someone) => p.people.list.map((who) => [who.def.id, who.spot, who.pose]);
    expect(places(guest)).toEqual(places(host));
    host.time.set(47);
    go(4, host, guest);
    expect(guest.time.total).toBeCloseTo(host.time.total, 1);
  });
  it('lets the other game carry on with everyone when the first leaves', async () => {
    const home = scenes.home!;
    const { host, guest } = await pair({ ...home, objects: [] }, (h) => {
      h.time.set(18.9);
      h.people.settle();
    });
    go(4, host, guest);
    host.together.close();
    guest.time.set(23.9);
    go(1, guest);
    expect(guest.people.list.every((p) => p.wish)).toBe(true);
    const walking = guest.people.list.filter((p) => !p.inside).map((p) => ({ p, x: p.position.x, z: p.position.z, way: 0 }));
    for (let i = 0; i < 12; i++) {
      go(0.5, guest);
      for (const w of walking) {
        const { x, z } = w.p.position;
        w.way += Math.hypot(x - w.x, z - w.z);
        [w.x, w.z] = [x, z];
      }
    }
    expect(walking.length).toBeGreaterThan(0);
    for (const { p, way } of walking) expect(p.inside || way > 1, p.who.name).toBe(true);
  });
});

describe('the guard dog', () => {
  const near = (dog: { position: { x: number; z: number } }, p: Someone) => Math.hypot(dog.position.x - p.cat.feet.x, dog.position.z - p.cat.feet.z);
  /** Sends a cat to a point. */
  const send = (p: Someone, x: number, z: number, run = true) => {
    const [dx, dz] = [x - p.cat.feet.x, z - p.cat.feet.z];
    const far = Math.hypot(dx, dz);
    Object.assign(p.intent, far < 0.15 ? { moveX: 0, moveZ: 0 } : { moveX: dx / far, moveZ: dz / far, run });
  };

  it('is in one place for both, goes for the nearest cat, and lets the other slip in', async () => {
    const { host, guest } = await pair(yardScene());
    const [a, b] = [host.dogs.list[0]!, guest.dogs.list[0]!];
    // The guest teases it from beyond the chain, the host waits at the gate.
    host.cat.teleport(39.4, 0.05, -9.8, Math.PI);
    guest.cat.teleport(47.45, 0.05, -14.3, Math.PI);
    go(0.3, host, guest);
    b.hear(guest.cat.feet);
    a.hear(guest.cat.feet);
    go(3, host, guest);
    expect(a.mood).toBe('chase');
    expect([a.target, b.target]).toEqual([guest.together.room!.you, guest.together.room!.you]);
    expect([a.driver, b.driver]).toEqual([guest.together.room!.you, guest.together.room!.you]);
    expect(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z)).toBeLessThan(0.1);
    expect(guest.life.status.health).toBe(100);
    let entered = false;
    for (let i = 0; i < 60 * 6 && !entered; i++) {
      if (host.cat.feet.z > -12.4) send(host, 39.4, -12.7);
      else if (host.cat.feet.x < 40.8) send(host, 41, -17.2);
      else send(host, 42.2, -20.4);
      go(1 / 60, host, guest);
      entered = host.world.doorAt(host.cat.feet.x, 0.05, host.cat.feet.z)?.id === DOOR.id;
    }
    expect(entered).toBe(true);
    expect([host.life.status.health, guest.life.status.health]).toEqual([100, 100]);
  });

  it('changes over to a cat that comes nearer, and only that one is bitten', async () => {
    const { host, guest } = await pair(yardScene());
    const [a, b] = [host.dogs.list[0]!, guest.dogs.list[0]!];
    guest.cat.teleport(47.45, 0.05, -14.3, Math.PI);
    host.cat.teleport(39.4, 0.05, -9.8, Math.PI);
    go(0.3, host, guest);
    a.hear(guest.cat.feet);
    b.hear(guest.cat.feet);
    go(2.5, host, guest);
    expect(near(b, guest)).toBeLessThan(near(b, host));
    host.cat.teleport(44.5, 0.05, -15.3, Math.PI);
    go(2.5, host, guest);
    expect([a.driver, b.driver]).toEqual([host.together.room!.you, host.together.room!.you]);
    expect(host.life.status.health).toBeLessThan(80);
    expect(guest.life.status.health).toBe(100);
    // The one it was after leaves: the other game carries on with it.
    host.together.close();
    go(1, guest);
    expect(b.driver).toBe(guest.together.room?.you ?? 0);
    expect(guest.dogs.list[0]!.fromStake(b.position)).toBeLessThan(b.def.chain);
  });
});

describe('cars', () => {
  it('are in one place for both, and each cat is run over only in its own game', async () => {
    const scene: SceneFile = {
      ...sceneWith(), structures: [{ id: 'ground', type: 'slab', area: [-60, -12, 60, 12], top: 0, material: 'asphalt' }],
      traffic: { ground: 0, cars: [{ id: 'one', look: 'red' }], routes: [{ id: 'on', points: [[-55, 0], [55, 0]] }], crossings: [] },
    };
    const { host, guest } = await pair(scene);
    host.cat.teleport(30, 0.05, 9, 0);
    guest.cat.teleport(25, 0.05, 0.3, 0);
    const [a, b] = [host.traffic.list[0]!, guest.traffic.list[0]!];
    Object.assign(a, { along: 40, wait: 0, speed: 7, stopAt: Infinity });
    go(1, host, guest);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.8);
    for (let i = 0; i < 9 * 60 && !guest.life.faint; i++) go(1 / 60, host, guest);
    expect(guest.life.faint?.harm).toBe('car');
    expect(host.life.status.health).toBe(100);
    go(3, host, guest);
    expect(a.speed).toBe(0); // it sees what has happened
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.3);
    // The one who drove leaves: the other game drives on.
    host.together.close();
    go(1, guest);
    guest.life.comeRound();
    guest.cat.teleport(30, 0.05, -9, 0);
    const { x } = b;
    go(4, guest);
    expect(b.x).toBeGreaterThan(x + 3);
  });
});

describe('a lost connection', () => {
  /** Two in a room; the guest's line can be cut, and opened again. */
  const shaky = async () => {
    const scene = sceneWith([{ id: 'ball', prefab: 'ball.yarn', position: [0, 0.05, 2] }, { id: 'sock', prefab: 'sock', position: [3, 0.02, 0] }]);
    const rooms = new Rooms();
    const [host, guest] = [await player(scene), await player(scene)];
    await host.together.enter(lineTo(rooms), 'home', null, { name: 'Miso', coat: 'black', home: 0 });
    let visitor: ReturnType<Rooms['visit']>;
    let up = true;
    const connect = async (): Promise<Line> => {
      if (!up) throw new Error('No room server');
      const line: Line = { send: () => {}, close: () => {}, onMessage: null, onClose: null };
      const mine = (visitor = rooms.visit((text) => line.onMessage?.(JSON.parse(text) as FromServer)));
      line.send = (message: ToServer) => mine.receive(JSON.stringify(message));
      line.close = () => mine.leave();
      return Object.assign(line, { cut: () => (mine.lose(), (line.send = () => {}), line.onClose?.()) });
    };
    guest.together.again = connect;
    const line = await connect();
    expect(await guest.together.enter(line, 'home', host.together.room!.code, { name: 'Pip', coat: 'white', home: 1 })).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve));
    guest.cat.teleport(3, 0.05, 3, 0);
    host.cat.teleport(-3, 0.05, -3, 0);
    go(0.5, host, guest);
    void visitor!;
    return { host, guest, cut: () => (guest.together['line'] as Line & { cut(): void }).cut(), net: (on: boolean) => (up = on) };
  };
  const back = async (p: Someone) => {
    for (let i = 0; i < 60 && p.together.lost; i++) await new Promise((resolve) => setTimeout(resolve, 50));
    expect(p.together.lost).toBe(false);
  };

  it('is mended without anyone going home, and what happened meanwhile is made up for', async () => {
    const { host, guest, cut } = await shaky();
    guest.life.inventory.hold({ id: 'mine', prefab: 'duck' });
    go(0.5, host, guest);
    cut();
    expect(guest.together.lost).toBe(true);
    expect(guest.together.online).toBe(true);
    expect(host.together.players).toHaveLength(2);
    // Meanwhile the host takes the ball away.
    host.world.remove('ball');
    go(0.5, host);
    await back(guest);
    go(0.5, host, guest);
    expect(guest.world.get('ball')).toBeUndefined();
    expect(guest.life.inventory.mouth?.id).toBe('mine');
    expect(host.together.others.size).toBe(1);
    expect(host.together.players.every((p) => !p.away)).toBe(true);
    // And they play on together.
    guest.life.drop();
    go(0.5, host, guest);
    expect(host.at('mine')).toBeDefined();
  });

  it('neither doubles nor loses things that changed hands at the last moment', async () => {
    const { host, guest, cut } = await shaky();
    const line = guest.together['line']!;
    line.send = () => {}; // already dead, but nobody has noticed
    guest.world.remove('sock');
    guest.life.inventory.hold({ id: 'sock', prefab: 'sock' });
    guest.world.addObject({ id: 'found', prefab: 'duck', position: [4, 0.05, 4] });
    go(0.3, host, guest);
    expect(host.at('sock')).toBeDefined();
    cut();
    await back(guest);
    go(0.5, host, guest);
    expect(host.at('sock')).toBeUndefined();
    expect(guest.world.get('sock')).toBeUndefined();
    expect(guest.life.inventory.mouth?.id).toBe('sock');
    expect(host.at('found')).toBeDefined();
    expect(guest.at('found')).toBeDefined();
  });

  it('hands the world over when the host drops out, who then takes up how it is', async () => {
    const { host, guest, cut, net } = await shaky();
    net(false);
    cut();
    expect(host.together.players.find((p) => p.name === 'Pip')?.away).toBe(true);
    host.life.fills.size;
    go(1, host);
    net(true);
    await back(guest);
    expect(Math.abs(host.time.total - guest.time.total)).toBeLessThan(0.05);
  });
});
