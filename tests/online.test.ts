import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { Allowance } from '../server/limits';
import { Rooms } from '../server/rooms';
import { Saves, savesHandler } from '../server/saves';
import { serveRooms } from '../server/sockets';
import { Pace } from '../src/engine/Pace';
import { CloudSave, showCode, tidyCode } from '../src/net/CloudSave';
import { ROOMS_PATH, SAVE_CODE, SAVES_PATH, type FromServer } from '../src/net/protocol';
import type { SaveFile } from '../src/systems/Save';

let folder = '';
let base = '';
let caller = 'one';
const http = createServer((q, r) => void keep(q, r).then((done) => done || r.writeHead(404).end()));
let keep: ReturnType<typeof savesHandler>;
let saves: Saves;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'cat-saves-'));
  saves = new Saves(join(folder, 'saves'));
  keep = savesHandler(saves, () => caller);
  serveRooms(http, { who: () => caller, mostEach: 3 });
  await new Promise<void>((go) => http.listen(0, '127.0.0.1', go));
  base = `127.0.0.1:${(http.address() as AddressInfo).port}`;
});
afterAll(async () => {
  http.closeAllConnections();
  http.close();
  await rm(folder, { recursive: true });
});

const game = (fun: number) => ({ version: 1, cat: { at: [fun, 0, 0], heading: 0 }, life: { status: {} } }) as unknown as SaveFile;
const device = () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  let now = game(1);
  const make = () => {
    const cloud = new CloudSave(store, (path, init) => fetch(`http://${base}${path as string}`, init));
    cloud['latest'] = () => now;
    return cloud;
  };
  return { make, cloud: make(), play: (n: number) => (now = game(n)) };
};

describe('saves on the server', () => {
  it('go from one device to another by their code, and back', async () => {
    caller = 'devices';
    const [a, b] = [device(), device()];
    await a.cloud.send();
    const code = a.cloud.code!;
    expect(code).toHaveLength(SAVE_CODE);
    expect(tidyCode(` ${showCode(code).toLowerCase()} `)).toBe(code);
    expect(((await b.cloud.adopt(showCode(code))) as SaveFile).cat.at[0]).toBe(1);
    b.play(2);
    b.cloud.touch();
    await b.cloud.send();
    // The first device starts again and finds what the second one did.
    expect((await a.make().look())?.cat.at[0]).toBe(2);
    expect(await a.make().look()).toBeNull();
  });
  it('are not overwritten by a device that did not know about newer ones', async () => {
    caller = 'conflict';
    const [a, b] = [device(), device()];
    await a.cloud.send();
    await b.cloud.adopt(a.cloud.code!);
    b.play(7);
    b.cloud.touch();
    await b.cloud.send();
    const newer: number[] = [];
    a.cloud.onNewer = (save) => newer.push(save.cat.at[0]);
    a.play(3);
    a.cloud.touch();
    await a.cloud.send();
    expect(newer).toEqual([7]);
    expect((((await saves.read(a.cloud.code!))!.save) as SaveFile).cat.at[0]).toBe(7);
  });
  it('can be deleted, and leave the code nowhere in the files', async () => {
    caller = 'delete';
    const a = device();
    await a.cloud.send();
    const code = a.cloud.code!;
    expect((await readdir(join(folder, 'saves'))).join()).not.toContain(code);
    await a.cloud.forget();
    expect(await saves.read(code)).toBeNull();
  });
  it('do without a server, and send later what it missed', async () => {
    const a = device();
    const broken = new CloudSave({ getItem: () => null, setItem: () => {}, removeItem: () => {} }, () => Promise.reject(new Error('away')));
    broken['latest'] = () => game(1);
    await broken.send();
    expect(broken.state).toBe('waiting');
    expect(await broken.adopt('ABCDEFGHJKMN')).toBeNull();
    caller = 'later';
    await a.cloud.send();
    a.play(5);
    a.cloud.touch();
    Object.assign(a.cloud, { ask: () => Promise.reject(new Error('away')) });
    await a.cloud.send();
    const again = a.make(); // even after the page was closed
    await again.send();
    expect((((await saves.read(again.code!))!.save) as SaveFile).cat.at[0]).toBe(5);
  });
  it('refuse nonsense, floods, guessing and other websites', async () => {
    const ask = (init: RequestInit) => fetch(`http://${base}${SAVES_PATH}`, init).then((r) => r.status, () => 0);
    caller = 'nonsense';
    expect(await ask({ method: 'POST', body: '{' })).toBe(400);
    expect(await ask({ method: 'POST', body: '{"save":"x"}' })).toBe(400);
    expect(await ask({ headers: { authorization: 'Save ../../etc/pa' } })).toBe(400);
    expect(await ask({ method: 'PATCH', headers: { authorization: 'Save ABCDEFGHJKMN' } })).toBe(405);
    expect([413, 0]).toContain(await ask({ method: 'POST', body: `{"save":{"version":1,"x":"${'x'.repeat(700_000)}"}}` }));
    expect(await ask({ method: 'POST', headers: { origin: 'https://elsewhere.example' }, body: '{}' })).toBe(403);
    caller = 'guesser';
    const answers: number[] = [];
    for (let i = 0; i < 14; i++) answers.push(await ask({ headers: { authorization: `Save ${Saves.code()}` } }));
    expect(answers.slice(0, 10)).toEqual(Array(10).fill(404));
    expect(answers.slice(-4)).toEqual(Array(4).fill(429));
  });
});

describe('the rooms on the internet', () => {
  const open = (origin = `http://${base}`) => new Promise<{ ws: WebSocket; heard: FromServer[]; wait: (t: string) => Promise<FromServer> }>((resolve, reject) => {
    const ws = new WebSocket(`ws://${base}${ROOMS_PATH}`, { origin });
    const heard: FromServer[] = [];
    ws.on('message', (d) => heard.push(JSON.parse(String(d)) as FromServer));
    ws.on('error', reject);
    const wait = async (t: string) => {
      for (let i = 0; i < 200; i++) {
        const at = heard.findIndex((m) => m.t === t);
        if (at >= 0) return heard.splice(at, 1)[0]!;
        await new Promise((go) => setTimeout(go, 10));
      }
      throw new Error(`Never heard "${t}"`);
    };
    ws.on('open', () => resolve({ ws, heard, wait }));
  });
  it('let a player back in after the line broke, but nobody else', async () => {
    caller = 'players';
    const [a, b] = [await open(), await open()];
    a.ws.send('{"t":"create","name":"Miso","coat":"black","home":0}');
    const { room, key, you } = (await a.wait('joined')) as Extract<FromServer, { t: 'joined' }>;
    b.ws.send(JSON.stringify({ t: 'join', room, name: 'Pip', coat: 'white', home: 1 }));
    const pip = (await b.wait('joined')) as Extract<FromServer, { t: 'joined' }>;
    expect(JSON.stringify(pip)).not.toContain(key);
    b.heard.length = 0;
    a.ws.terminate();
    const without = (await b.wait('players')) as Extract<FromServer, { t: 'players' }>;
    expect(without.players.find((p) => p.id === you)?.away).toBe(true);
    expect(without.keeper).toBe(pip.you);
    const thief = await open();
    thief.ws.send(JSON.stringify({ t: 'back', room, key: 'guess' }));
    expect(await thief.wait('error')).toEqual({ t: 'error', why: 'no-room' });
    thief.ws.close();
    await new Promise((go) => setTimeout(go, 50));
    const again = await open();
    again.ws.send(JSON.stringify({ t: 'back', room, key }));
    expect(((await again.wait('back')) as Extract<FromServer, { t: 'back' }>).players).toHaveLength(2);
    again.ws.close();
    b.heard.length = 0;
    // Leaving on purpose is for good.
    expect(((await b.wait('players')) as Extract<FromServer, { t: 'players' }>).players).toHaveLength(1);
    b.ws.close();
  });
  it('refuse other websites, too many lines from one place, and floods', async () => {
    caller = 'crowd';
    await expect(open('https://elsewhere.example')).rejects.toThrow();
    const three = [await open(), await open(), await open()];
    await expect(open()).rejects.toThrow('503');
    const closed = new Promise((go) => three[0]!.ws.on('close', go));
    for (let i = 0; i < 2500; i++) three[0]!.ws.send('{}');
    await closed;
    three.forEach(({ ws }) => ws.close());
  });
  it('send a player home who does not come back in time', () => {
    const due: (() => void)[] = [];
    const rooms = new Rooms(Math.random, (work) => (due.push(work), () => {}));
    const player = rooms.visit(() => {});
    player.receive('{"t":"create","name":"a","coat":""}');
    player.lose();
    expect(rooms.count).toBe(1);
    due.forEach((work) => work());
    expect(rooms.count).toBe(0);
  });
});

it('an allowance runs out and fills up again', () => {
  let now = 0;
  const some = new Allowance(3, 1, () => now);
  expect([some.take(), some.take(), some.take(), some.take()]).toEqual([true, true, true, false]);
  now += 2000;
  expect([some.take(2), some.take()]).toEqual([true, false]);
});

it('the picture gets coarser on slow devices, finer again on fast ones, and then stays put', () => {
  const pace = new Pace(1.5);
  const run = (seconds: number, cost: (ratio: number) => number) => {
    let changes = 0;
    for (let t = 0; t < seconds;) {
      const dt = Math.max(1 / 60, cost(pace.ratio));
      t += dt;
      if (pace.frame(dt)) changes++;
    }
    return changes;
  };
  run(40, (r) => r * r * 0.018);
  expect(pace.ratio).toBeLessThan(1.2);
  expect(pace.ratio).toBeGreaterThan(0.9);
  expect(run(60, (r) => r * r * 0.018)).toBeLessThan(4);
  pace.frame(9); // a pause says nothing
  expect(pace.ratio).toBeGreaterThan(0.9);
});
