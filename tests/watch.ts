import * as THREE from 'three';
import { expect } from 'vitest';
import { TUNING } from '../src/config/tuning';
import { Layer, seeing } from '../src/engine/Physics';
import type { CatAction } from '../src/player/CatView';
import { RiggedCat } from '../src/player/RiggedCat';
import { loadCat, setup, scenes } from './helpers';

/** Runs the visible cat alongside the simulation and measures how deep it enters solid things. */
export async function watch(scene: unknown) {
  const game = await setup(scene);
  const { cat, physics, world } = game;
  const view = new RiggedCat(await loadCat(), false);
  const position = new THREE.Vector3();
  const point = new THREE.Vector3();
  const worst = new Map<string, number>();
  let frames = 0;
  let clipped = 0;
  let lastHeading = cat.heading;
  const busy: { action: CatAction | null; time: number } = { action: null, time: 0 };
  const frame = () => {
    position.copy(cat.feet as THREE.Vector3);
    const turnSpeed = (cat.heading - lastHeading) / TUNING.step;
    lastHeading = cat.heading;
    view.update({ ...pick(cat), position, turnSpeed, action: busy.action, actionTime: busy.time }, TUNING.step);
    if (frames++ % 5) return;
    view.root.updateMatrixWorld(true);
    let deepest = 0;
    let deepestPart = '';
    view.root.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh) || (o.material as THREE.Material).name === 'Whisker') return;
      const vertices = o.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i += 23) {
        o.getVertexPosition(i, point).applyMatrix4(o.matrixWorld);
        physics.world.intersectionsWithPoint(point, (collider) => {
          const surface = collider.projectPoint(point, false)!.point;
          const depth = point.distanceTo(surface as THREE.Vector3);
          const bone = o.skeleton.bones[o.geometry.getAttribute('skinIndex').getX(i)]!.name;
          const part = `${bone} in ${world.entityOf(collider)?.id}`;
          if (depth > (worst.get(part) ?? 0)) worst.set(part, depth);
          if (depth > deepest) [deepest, deepestPart] = [depth, part];
          return true;
        }, undefined, seeing(Layer.structure | Layer.furniture | Layer.prop));
      }
    });
    if (deepest > 0.02) {
      clipped++;
      if (process.env.CLIP) console.log(cat.state, [position.x, position.y, position.z, cat.tailRoom, cat.bodyShift, cat.speed, deepest].map((v) => v.toFixed(2)).join(' '), `heading ${((cat.heading * 57.3) % 360).toFixed()}`, deepestPart);
    }
  };
  const report = () => [...worst].sort((a, b) => b[1] - a[1]).slice(0, 12)
    .map(([part, depth]) => `${part}: ${(depth * 100).toFixed(1)} cm`);
  const depth = () => Math.max(0, ...worst.values());
  return { ...game, busy, forget: () => worst.clear(), worst, frame, report, depth, share: () => clipped / Math.ceil(frames / 5) };
}

const pick = (c: Awaited<ReturnType<typeof setup>>['cat']) => ({
  heading: c.heading, state: c.state, speed: c.speed, verticalSpeed: c.verticalSpeed,
  sneaking: c.sneaking, bodyShift: c.bodyShift, tailRoom: c.tailRoom, landingSpeed: c.landingSpeed, action: null, actionTime: 0, sinceSwat: Infinity, sinceMeow: Infinity, sleepy: 0, groundOffset: c.groundOffset, blocked: c.blocked, company: 1,
});

/** Lets the cat run and jump about at random and checks how much of it entered solid things. */
export const playAtRandom = async (id: string, seed: number, x: number, z: number): Promise<void> => {
  const { share, report } = await roam(id, seed, x, z);
  expect(share, report.join('\n')).toBeLessThan(0.03);
};

export const roam = async (id: string, seed: number, x: number, z: number): Promise<{ share: number; report: string[] }> => {
  const { cat, run, frame, share, report } = await watch(scenes[id]);
  cat.teleport(x, 0.05, z);
  let n = seed * 7919;
  const random = () => ((n = (n * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    const angle = random() * Math.PI * 2;
    run(0.3 + random() * 0.9, {
      moveX: Math.sin(angle), moveZ: Math.cos(angle),
      run: random() < 0.4, sneak: random() < 0.2,
      jumpPressed: random() < 0.4, jumpHeld: random() < 0.7,
    }, frame);
    run(random() * 0.3, {}, frame);
  }
  if (process.env.CLIP) console.log(seed, (share() * 100).toFixed(1) + '%', report());
  return { share: share(), report: report() };
};
