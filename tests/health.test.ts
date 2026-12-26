import { describe, expect, it } from 'vitest';
import { LIFE } from '../src/config/life';
import { CLINIC, createPrefabs, loadScene } from '../src/content';
import { MAX_PLAYERS } from '../src/net/protocol';
import { Status } from '../src/systems/Status';
import { scenes, sceneWith, setup } from './helpers';
import { live } from './live';

const still = { running: false, asleep: false };

describe('health', () => {
  it('falls once there is nothing to eat or drink, faster when both are gone, and comes back', () => {
    const status = new Status();
    const wait = (n: number) => { for (let i = 0; i < n; i++) status.update(1, still); };
    status.needs.food = 0;
    status.needs.water = 100;
    wait(30);
    expect(status.health).toBeCloseTo(100 - (30 / LIFE.health.toFaint) * 100, 0);
    status.needs.water = 0;
    const before = status.health;
    wait(10);
    expect(before - status.health).toBeCloseTo((20 / LIFE.health.toFaint) * 100, 0);
    expect(status.harm).toBe('water');
    status.needs.food = status.needs.water = 90;
    const low = status.health;
    wait(30);
    expect(status.health).toBeGreaterThan(low + 5);
  });
  it('stays full in relaxed mode, and is full in saves from before', () => {
    const status = new Status();
    status.relaxed = true;
    status.needs.food = 0;
    status.update(500, still);
    status.hurt(80, 'injury');
    expect(status.health).toBe(100);
    const { health: _, ...old } = status.save();
    const loaded = new Status();
    loaded.health = 3;
    loaded.load(old);
    expect(loaded.health).toBe(100);
  });
});

describe('getting hurt', () => {
  it('does not come from what a cat can jump, but from a long fall', async () => {
    const { life, cat, go, put, said } = await live([]);
    put(0, 1.8, 0);
    go(1);
    expect(life.status.health).toBe(100);
    put(0, 3.2, 0);
    go(1);
    expect(life.status.health).toBeLessThan(90);
    expect(life.status.health).toBeGreaterThan(40);
    expect(said).toContain('Ouch! That was too high.');
    expect(cat.canRun).toBe(false);
    cat.teleport(0, 7, 0);
    go(2);
    expect(life.faint?.harm).toBe('injury');
  });
  it('comes from walking on broken pieces and from a hot stove, not from standing near', async () => {
    const { life, go, put } = await live([{ id: 'piece', prefab: 'shard', position: [0, 0.01, 1] }, { id: 'stove', prefab: 'stove', position: [4, 0, 0] }]);
    go(2);
    expect(life.status.health).toBe(100);
    go(1, { moveZ: 1 });
    expect(life.status.health).toBeCloseTo(86, 0);
    put(4, 0.9, 0);
    go(3);
    expect(life.status.health).toBeLessThan(75);
  });
});

describe('fainting', () => {
  it('happens once, stops everything, and ends when someone has looked after the cat', async () => {
    const { life, go, cat } = await live([{ id: 'bowl', prefab: 'bowl.food', position: [0, 0, 0.35] }]);
    const seen: string[] = [];
    life['events'].on('cat:fainted', ({ harm }) => seen.push(harm));
    life['events'].on('cat:woke', () => seen.push('woke'));
    life.inventory.hold({ id: 'a', prefab: 'treat' });
    life.status.needs.water = 0;
    life.status.health = 1;
    go(3);
    expect(seen).toEqual(['water']);
    expect(life.showing).toBe('sleep');
    life.use();
    life.swat();
    life.pickOrDrop();
    expect([life.action, life.inventory.mouth?.id]).toEqual([null, 'a']);
    go(5);
    expect(life.faint).not.toBeNull();
    life.comeRound();
    go(LIFE.faint.dizzy + 0.2);
    expect(seen).toEqual(['water', 'woke']);
    expect(life.faint).toBeNull();
    expect(life.status.needs.water).toBeGreaterThan(70);
    expect(life.status.conditions.has('mending')).toBe(true);
    go(1, { moveX: 1 });
    expect(cat.feet.x).toBeGreaterThan(0.5);
  });
  it('wakes a sleeping cat before it comes to that', async () => {
    const { life, go } = await live([{ id: 'bed', prefab: 'cat.cushion', position: [0, 0, 0.2] }]);
    life.status.needs.energy = 20;
    life.use();
    go(1);
    expect(life.asleep).toBe(true);
    life.status.needs.water = 0.001;
    go(1);
    expect(life.asleep).toBe(false);
    expect(life.status.health).toBeGreaterThan(95);
  });
});

describe('the clinic', () => {
  it('has a free bed for every player, from which the cat can walk out', async () => {
    const beds = (await loadScene(CLINIC)).markers.filter((m) => m.type === 'patient');
    expect(beds.length).toBeGreaterThanOrEqual(MAX_PLAYERS);
    const { cat, run } = await setup(scenes[CLINIC]);
    for (const { position: [x, y, z], rotation = 0 } of beds) {
      cat.teleport(x, y, z, (rotation * Math.PI) / 180);
      run(0.5);
      expect(Math.hypot(cat.feet.x - x, cat.feet.z - z)).toBeLessThan(0.05);
      expect(cat.feet.y).toBeLessThan(0.16);
      // Through the ward, through the doorway, and past the desk to the flap.
      for (const [tx, tz] of [[x, 5.8], [5.4, 3.6], [3.6, 3.6], [2.9, 0.4]] as const) {
        for (let i = 0; i < 600 && Math.hypot(cat.feet.x - tx, cat.feet.z - tz) > 0.15; i++) {
          const [dx, dz] = [tx - cat.feet.x, tz - cat.feet.z];
          const far = Math.hypot(dx, dz);
          run(1 / 60, { moveX: dx / far, moveZ: dz / far });
        }
        expect(Math.hypot(cat.feet.x - tx, cat.feet.z - tz), `to ${tx}, ${tz}`).toBeLessThan(0.2);
      }
    }
  });
  it('has food, water and a toilet', () => {
    const prefabs = createPrefabs();
    const types = scenes[CLINIC]!.objects.flatMap((o) => prefabs.get(o.prefab).components?.map((c) => c.type) ?? []);
    expect(types.filter((t) => t === 'container').length).toBeGreaterThanOrEqual(2);
    void sceneWith;
  });
});
