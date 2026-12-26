import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/config/tuning';
import { sceneWith, setup } from './helpers';

const T = TUNING.cat;
const forward = { moveX: 0, moveZ: 1 };

describe('ground movement', () => {
  it('rests on the ground', async () => {
    const { cat } = await setup();
    expect(cat.grounded).toBe(true);
    expect(cat.feet.y).toBeCloseTo(0, 1);
    expect(cat.state).toBe('idle');
  });

  it.each([
    ['walk', {}, T.walkSpeed],
    ['run', { run: true }, T.runSpeed],
    ['sneak', { sneak: true }, T.sneakSpeed],
  ])('reaches %s speed', async (state, keys, speed) => {
    const { cat, run } = await setup();
    run(1, { ...forward, ...keys });
    expect(cat.speed).toBeCloseTo(speed, 1);
    expect(cat.state).toBe(state);
  });

  it('turns to face where it walks and stops quickly', async () => {
    const { cat, run } = await setup();
    run(0.5, { moveX: 1 });
    expect(cat.heading).toBeCloseTo(Math.PI / 2, 2);
    run(0.3);
    expect(cat.speed).toBeLessThan(0.01);
  });

  it('is stopped by walls, even when running', async () => {
    const { cat, run } = await setup(sceneWith([], [
      { id: 'w', type: 'wall', from: [-5, 3], to: [5, 3], height: 2, material: 'plaster.white' },
    ]));
    run(2, { ...forward, run: true });
    expect(cat.feet.z).toBeLessThan(3 - 0.06 - T.radius + 0.01);
    expect(cat.feet.z).toBeGreaterThan(2.7);
    expect(cat.bodyShift).toBeLessThan(-0.1);
  });

  it('walks up low steps but not a crate', async () => {
    const { cat, run } = await setup(sceneWith([
      { id: 's', prefab: 'block.step', position: [0, 0, 1] },
      { id: 'c', prefab: 'crate.small', position: [0, 0, 3] },
    ]));
    let highest = 0;
    run(3, forward, () => (highest = Math.max(highest, cat.feet.y)));
    expect(highest).toBeGreaterThan(0.09);
    expect(highest).toBeLessThan(0.2);
    expect(cat.feet.z).toBeLessThan(2.8);
  });
});

describe('jumping', () => {
  const jumpHeight = async (hold: number) => {
    const { cat, run } = await setup();
    const start = cat.feet.y;
    let top = 0;
    const track = () => (top = Math.max(top, cat.feet.y - start));
    run(hold, { jumpPressed: true, jumpHeld: true }, track);
    run(1.2 - hold, {}, track);
    expect(cat.grounded).toBe(true);
    return top;
  };

  it('reaches full height when held', async () => {
    expect(await jumpHeight(1)).toBeCloseTo(1.15, 1);
  });

  it('makes a small hop when tapped', async () => {
    const h = await jumpHeight(0.05);
    expect(h).toBeGreaterThan(0.35);
    expect(h).toBeLessThan(0.65);
  });

  it('cannot jump again in mid-air', async () => {
    const { cat, run } = await setup();
    run(0.3, { jumpPressed: true, jumpHeld: true });
    const before = cat.verticalSpeed;
    run(0.05, { jumpPressed: true, jumpHeld: true });
    expect(cat.verticalSpeed).toBeLessThan(before);
  });

  it('remembers a jump pressed just before landing', async () => {
    const { cat, run } = await setup();
    run(0.05, { jumpPressed: true, jumpHeld: true });
    while (!(cat.verticalSpeed < 0 && cat.feet.y < 0.25)) run(TUNING.step);
    run(0.2, { jumpPressed: true, jumpHeld: true });
    expect(cat.verticalSpeed).toBeGreaterThan(1);
  });

  const jumpOnto = async (prefab: string, distance: number) => {
    const { cat, run } = await setup(sceneWith([{ id: 'x', prefab, position: [0, 0, distance] }]));
    run(0.6, { ...forward, jumpPressed: true, jumpHeld: true });
    run(0.6);
    return cat.feet.y;
  };

  it('lands on a kitchen counter', async () => {
    expect(await jumpOnto('counter.kitchen', 1.1)).toBeCloseTo(0.9, 1);
  });

  it('cannot reach the top of the fridge from the floor', async () => {
    expect(await jumpOnto('fridge', 1.1)).toBeLessThan(0.1);
  });

  it('cannot clear a fence without a stepping stone', async () => {
    const { cat, run } = await setup(sceneWith([], [
      { id: 'f', type: 'wall', from: [-5, 1], to: [5, 1], height: 1.5, material: 'wood.fence' },
    ]));
    let top = 0;
    run(1.5, { ...forward, jumpPressed: true, jumpHeld: true }, () => (top = Math.max(top, cat.feet.y)));
    expect(top).toBeLessThan(1.45);
    expect(cat.feet.z).toBeLessThan(1);
  });

  it('is lifted over an edge it nearly reaches', async () => {
    const { cat, run } = await setup(sceneWith([], [
      { id: 'l', type: 'wall', from: [-5, 1], to: [5, 1], height: 1.28, thickness: 0.6, material: 'wood.fence' },
    ]));
    run(0.7, { ...forward, jumpPressed: true, jumpHeld: true });
    expect(cat.feet.y).toBeCloseTo(1.28, 1);
    expect(cat.grounded).toBe(true);
  });
});

describe('small spaces', () => {
  const sofa = sceneWith([{ id: 'sofa', prefab: 'sofa.two-seat', position: [0, 0, 1.2] }]);

  it('is too tall to walk under a sofa', async () => {
    const { cat, run } = await setup(sofa);
    run(2, forward);
    expect(cat.feet.z).toBeLessThan(0.8);
  });

  it('sneaks under, and stays low until there is room to stand', async () => {
    const { cat, run } = await setup(sofa);
    run(1.7, { ...forward, sneak: true });
    expect(cat.feet.z).toBeGreaterThan(0.9);
    run(0.2);
    expect(cat.sneaking).toBe(true);
    run(3, forward);
    expect(cat.feet.z).toBeGreaterThan(2);
    expect(cat.sneaking).toBe(false);
  });

  it('fits through a cat flap', async () => {
    const { cat, run } = await setup(sceneWith([], [{
      id: 'w', type: 'wall', from: [-2, 1], to: [2, 1], height: 2.7, material: 'plaster.white',
      openings: [{ type: 'catflap', at: 2, width: 0.34, height: 0.38 }],
    }]));
    run(2, forward);
    expect(cat.feet.z).toBeGreaterThan(1.5);
  });
});

it('climbs a flight of low steps without counting as jumping', async () => {
  const { cat, run } = await setup(sceneWith([
    { id: 'a', prefab: 'block.step', position: [0, 0, 1] },
    { id: 'b', prefab: 'block.step', position: [0, 0, 1.4] },
    { id: 'c', prefab: 'block.step', position: [0, 0.1, 1.4] },
  ]));
  const states = new Set<string>();
  let highest = 0;
  run(1, forward, () => {
    states.add(cat.state);
    highest = Math.max(highest, cat.feet.y);
  });
  expect(highest).toBeGreaterThan(0.19);
  expect([...states]).toEqual(['walk']);
});

it('pushes light objects', async () => {
  const { world, run } = await setup(sceneWith([{ id: 'box', prefab: 'box.cardboard', position: [0, 0, 1] }]));
  run(1.5, forward);
  expect(world.get('box')!.body.translation().z).toBeGreaterThan(1.2);
});
