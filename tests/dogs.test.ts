import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader, type GLTFLoaderPlugin } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { DOG } from '../src/config/dogs';
import { Layer } from '../src/engine/Physics';
import { DogView } from '../src/npc/DogView';
import type { Mood } from '../src/npc/Dog';
import { GATE_X, GATE_Z, yard } from './dogyard';

(globalThis as { self?: unknown }).self ??= globalThis; // the model loader expects a browser

type Yard = Awaited<ReturnType<typeof yard>>;
const [DOOR_X, DOOR_Z] = [42.2, -20.4];

/** Goes through the gate and on to the bakery. Returns what came of it. */
function goIn(y: Yard, move: () => object, seconds = 6): 'in' | 'bitten' | 'neither' {
  const before = y.bites();
  for (let i = 0; i < seconds * 60; i++) {
    y.step(move());
    if (y.inside()) return 'in';
    if (y.bites() > before) return 'bitten';
  }
  return 'neither';
}
const straight = (y: Yard, how: object = { run: true }) => () => (y.cat.feet.z > GATE_Z - 0.8 ? y.toward(GATE_X, GATE_Z - 1.1, how) : y.toward(DOOR_X, DOOR_Z, how));

/** Puts the cat right beside the awake dog, which stands at a place in its circle. */
function put(y: Yard, x: number, z: number, turn: number): void {
  y.put(x, z);
  y.dog.lead({ ...y.dog.state(), mood: 'chase', target: 0, x: x + Math.sin(turn) * 0.45, z: z + Math.cos(turn) * 0.45, heading: 0.4 });
}

describe('the guard dog', () => {
  it('catches a cat that simply runs for the door, but seldom one that steps aside in time', async () => {
    const y = await yard();
    const { dog, cat, put } = y;
    const got: string[] = [];
    for (const [x, z] of [[39.2, -10.8], [39.4, -10], [39.6, -9], [39.3, -9.5], [39.5, -8.5]] as const) {
      y.life.status.conditions.clear();
      y.life.status.health = y.life.status.needs.energy = 100;
      dog.settle();
      put(x, z);
      expect(goIn(y, straight(y)), `straight from ${x}, ${z}`).toBe('bitten');
      y.life.status.conditions.clear();
      dog.settle();
      put(x, z);
      const run = straight(y);
      got.push(goIn(y, () => {
        const go = run() as { moveX: number; moveZ: number };
        const [rx, rz] = [cat.feet.x - dog.position.x, cat.feet.z - dog.position.z];
        if (cat.feet.z > GATE_Z - 0.8 || Math.hypot(rx, rz) > 2.6 || dog.mood !== 'chase') return go;
        const [hx, hz] = [Math.sin(dog.heading), Math.cos(dog.heading)];
        const side = Math.sign(hx * rz - hz * rx) || 1;
        return { moveX: -hz * side * 0.9 + go.moveX * 0.45, moveZ: hx * side * 0.9 + go.moveZ * 0.45, run: true };
      }));
    }
    expect(got.filter((how) => how === 'in').length, got.join()).toBeGreaterThanOrEqual(3);
  });

  it('does not hear a sneaking cat in its sleep, but sees one when it is awake', async () => {
    const y = await yard();
    for (const [mood, result] of [['sleep', 'in'], ['rest', 'bitten']] as const) {
      y.dog.settle();
      y.dog.mood = mood;
      y.put(GATE_X, GATE_Z + 0.4);
      expect(goIn(y, straight(y, { sneak: true }), 17), mood).toBe(result);
    }
  });

  it('never gets further than its chain, nor into walls or the cat', async () => {
    const y = await yard();
    const { dog, cat, step, put, toward, physics } = y;
    y.life.status.relaxed = true;
    put(40, -14);
    let [goal, left, closest] = [[40, -14] as [number, number], 0, 9];
    for (let i = 0; i < 60 * 60; i++) {
      if ((left -= 1 / 60) <= 0) {
        const r = Math.abs(Math.sin(i * 12.9)) * 7;
        goal = [42.2 + Math.sin(i * 3.7) * r, Math.min(-9, -16.2 + Math.cos(i * 3.7) * r)];
        left = 1.2;
      }
      step(toward(...goal));
      expect(dog.fromStake(dog.collar)).toBeLessThan(dog.def.chain + 0.02);
      const { x, y: h, z } = dog.position;
      expect(physics.touchesBall({ x, y: h + 0.45, z }, 0.1, Layer.structure | Layer.furniture), `dog at ${x}, ${z}`).toBe(false);
      if (cat.feet.y - h > 0.4) continue;
      const along = THREE.MathUtils.clamp((cat.feet.x - x) * Math.sin(dog.heading) + (cat.feet.z - z) * Math.cos(dog.heading), -DOG.body.half, DOG.body.half);
      closest = Math.min(closest, Math.hypot(cat.feet.x - x - Math.sin(dog.heading) * along, cat.feet.z - z - Math.cos(dog.heading) * along));
    }
    expect(closest).toBeGreaterThan(0.1);
    expect(y.life.status.health).toBe(100);
    expect(y.heard).toContain('The dog nips at your tail. It only wants to play.');
  });

  it('hurts the cat, which drops what it has and can run for a moment; too many bites and it faints', async () => {
    const y = await yard();
    const { life, dog, cat, wait, put } = y;
    life.inventory.hold({ id: 'stolen', prefab: 'bun' });
    put(43.6, -16.6);
    for (let i = 0; i < 300 && !y.bites(); i++) y.step();
    expect(y.bites()).toBe(1);
    expect(life.status.health).toBeCloseTo(100 - DOG.bite.damage, 0);
    expect(life.inventory.mouth).toBeNull();
    expect(y.world.get('stolen')).toBeDefined();
    wait(0.1);
    expect(cat.canRun).toBe(true);
    // It lets go for a while, and has not forgotten the cat.
    const { time } = dog;
    expect(time).toBeLessThan(0.5);
    wait(1.4);
    expect(y.bites()).toBe(1);
    wait(20);
    expect(life.faint?.harm).toBe('injury');
    const bites = y.bites();
    wait(8);
    expect(y.bites()).toBe(bites);
    expect(dog.lying).toBe(true);
    expect(Math.hypot(dog.position.x - dog.def.position[0], dog.position.z - dog.def.position[2])).toBeLessThan(0.2);
  });

  it('gets hold of a cat that keeps still beside it or behind it', async () => {
    const y = await yard();
    for (const [x, z] of [[43.4, -15.2], [42, -17.3], [40.6, -15], [43.6, -18]] as const) {
      for (const turn of [0, 1.6, 3.1, 4.7]) {
        y.dog.settle();
        y.life.status.health = 100;
        put(y, x, z, turn);
        const before = y.bites();
        for (let i = 0; i < 4 * 60 && y.bites() === before; i++) y.step();
        expect(y.bites() - before, `${x}, ${z}, ${turn}`).toBe(1);
      }
    }
  });

  it('cannot reach a cat on the crates, or one outside its circle, and barks at it', async () => {
    const y = await yard();
    const { dog, wait, put } = y;
    for (const [x, z, h] of [[45.05, -13.4, 0.8], [37.3, -19.4, 0.05], [47.45, -12.2, 0.05]] as const) {
      dog.settle();
      put(x, z, h);
      dog.hear(y.cat.feet);
      const { barks } = dog;
      wait(6);
      expect(y.bites(), `${x}, ${z}`).toBe(0);
      expect(dog.barks - barks, `${x}, ${z}`).toBeGreaterThan(4);
    }
  });
});

describe('how the dog looks', () => {
  it('keeps its paws on the ground and the chain in one piece, whatever it does', async () => {
    const file = readFileSync('public/assets/dogs/shepherd.glb');
    const noImages = (): GLTFLoaderPlugin => ({ name: 'EXT_texture_webp', loadTexture: async () => new THREE.Texture() });
    const model = await new GLTFLoader().register(noImages as Parameters<GLTFLoader['register']>[0]).parseAsync(new Uint8Array(file).buffer, '');
    const y = await yard();
    const { dog, step, put, world, toward } = y;
    y.life.status.relaxed = true;
    const view = new DogView(model, dog.def);
    const point = new THREE.Vector3();
    const lowest = (part: string) => Math.min(...['L', 'R'].map((s) => model.scene.getObjectByName(`${part}_Paw_${s}`)!.getWorldPosition(point).y)) - dog.def.position[1];
    const seen = new Set<Mood>();
    put(39, -12.6);
    for (let i = 0; i < 60 * 25; i++) {
      step(i < 60 ? {} : toward(42.2 + Math.sin(i / 150) * 4.6, -16.2 + Math.cos(i / 150) * 4.2));
      world.interpolate(1);
      view.update(1 / 60, dog, 3);
      if (i < 30) continue;
      seen.add(dog.mood);
      for (const part of ['Front', 'Hind']) expect(lowest(part), `${part} paw, ${dog.mood}, ${dog.time}`).toBeGreaterThan(0.015);
      expect(view.chain.stretch, `${dog.mood} ${i}`).toBeLessThan(1.25);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['chase', 'bite']));
  });
});
