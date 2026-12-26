import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMaterials, createPrefabs } from '../src/content';
import { validateScene } from '../src/scene/validate';
import { wallPieces } from '../src/scene/structures/wall';
import type { WallDef } from '../src/scene/schema';
import { sceneWith, setup, scenes } from './helpers';

const check = (scene: unknown) => validateScene(scene, createPrefabs(), createMaterials());

describe('scene files', () => {
  it.each(Object.keys(scenes))('%s is valid and the cat spawns safely', async (id) => {
    expect(check(scenes[id])).toEqual([]);
    const { world, cat, run } = await setup(scenes[id]);
    const [x, y, z] = world.marker('catSpawn')!.position;
    cat.teleport(x, y + 0.02, z);
    run(1);
    expect(cat.grounded).toBe(true);
    expect(Math.hypot(cat.feet.x - x, cat.feet.z - z)).toBeLessThan(0.05);
  });

  it('explains what is wrong', () => {
    const scene = sceneWith([
      { id: 'a', prefab: 'nope', position: [0, 0, 0] },
      { id: 'a', prefab: 'cup', position: [0, 0, 0] },
    ]);
    expect(check(scene).join('\n')).toMatch(/unknown prefab "nope"[\s\S]*used twice/);
    expect(check({ version: 99 })[0]).toMatch(/version 99/);
    expect(check(null)).toHaveLength(1);
  });

  it('keeps the current world when a file is invalid', async () => {
    const { world } = await setup();
    expect(() => world.load({ version: 99 })).toThrow(/Invalid scene/);
    expect(world.get('ground')).toBeDefined();
  });
});

describe('walls', () => {
  const wall: WallDef = {
    id: 'w', type: 'wall', from: [0, 0], to: [4, 0], height: 2.7, material: 'plaster.white',
    openings: [
      { type: 'window', at: 3, width: 1, height: 1, sill: 1 },
      { type: 'doorway', at: 1, width: 1, height: 2 },
    ],
  };
  it('leaves exactly the openings empty', () => {
    const area = wallPieces(wall)
      .filter((p) => p.kind === 'solid')
      .reduce((sum, p) => sum + (p.u1 - p.u0) * (p.y1 - p.y0), 0);
    expect(area).toBeCloseTo((4 + 0.12) * 2.7 - 2 - 1, 5);
  });
  it('rejects openings that do not fit', () => {
    const bad = { ...wall, openings: [{ type: 'window' as const, at: 3.8, width: 1, height: 1 }] };
    expect(check(sceneWith([], [bad]))[0]).toMatch(/past the wall end/);
  });
});

describe('editing a running world', () => {
  it('adds, moves and removes objects without leaving anything behind', async () => {
    const { world, physics } = await setup();
    const count = () => [physics.world.bodies.len(), physics.world.colliders.len(), world.root.children.length];
    const before = count();
    world.addObject({ id: 't', prefab: 'table.dining', position: [2, 0, 2] });
    world.move('t', [4, 0, 1], 90);
    expect(world.get('t')!.root.position.x).toBeCloseTo(4);
    expect(() => world.addObject({ id: 't', prefab: 'cup', position: [0, 0, 0] })).toThrow(/already exists/);
    world.remove('t');
    expect(count()).toEqual(before);
  });
});

it('engine and scene code never depend on gameplay', () => {
  for (const layer of ['engine', 'scene']) {
    const dir = join('src', layer);
    for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
      if (!file.endsWith('.ts')) continue;
      expect(readFileSync(join(dir, file), 'utf8'), file).not.toMatch(
        /from '[./]+\/(player|camera|modes|systems|npc|ui|content)\b/,
      );
    }
  }
});
