import type { Vec3 } from '../engine/Physics';
import type { World } from '../scene/World';

/** Water that is too deep to stand in. */
export interface Deep {
  x: number;
  z: number;
  /** Height of its surface. */
  level: number;
  /** How far from the middle a cat still falls in. */
  radius: number;
  /** How far from the middle paws get wet. */
  shallows: number;
}

/** All deep water in the scene: objects with a `deep` part, whose `size` is how wide the deep is and `shallows` how wide the water. */
export function* deepWater(world: World): Generator<Deep> {
  for (const entity of world.all()) {
    const deep = entity.component('deep');
    if (!deep) continue;
    const { x, y, z } = entity.body.translation();
    yield { x, z, level: y + (deep.at?.[1] ?? 0), radius: (deep.size?.[0] ?? 1) / 2, shallows: Number(deep.shallows ?? 0) / 2 };
  }
}

/** What the paws are in. Above the surface it is nothing: the cat jumps over, or stands on the rim. */
export function waterAt(world: World, feet: Vec3): { water: Deep; deep: boolean } | null {
  for (const water of deepWater(world)) {
    const away = Math.hypot(feet.x - water.x, feet.z - water.z);
    if (away < Math.max(water.radius, water.shallows) && feet.y < water.level + 0.04) return { water, deep: away < water.radius };
  }
  return null;
}

/** Keeps a place on the bank, so that a drinking cat does not slide in. */
export function ashore(world: World, place: Vec3): void {
  for (const { x, z, radius } of deepWater(world)) {
    const away = Math.hypot(place.x - x, place.z - z);
    if (away >= radius + 0.05 || away < 0.01) continue;
    const out = (radius + 0.05) / away;
    [place.x, place.z] = [x + (place.x - x) * out, z + (place.z - z) * out];
  }
}
