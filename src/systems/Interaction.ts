import * as THREE from 'three';
import type { Entity } from '../scene/Entity';
import type { ComponentDef } from '../scene/schema';
import type { World } from '../scene/World';
import type { Vec3 } from '../engine/Physics';

export type ActionKind = 'eat' | 'drink' | 'toilet' | 'sleep' | 'scratch' | 'groom' | 'pet' | 'bin';

export interface Target {
  action: ActionKind;
  entity: Entity;
  component: ComponentDef;
  /** The exact point the cat uses. */
  spot: THREE.Vector3;
  score: number;
}

interface Rule {
  action: ActionKind;
  /** Whether the cat stands on the spot or faces it from beside it. */
  stand: 'on' | 'beside';
  reach: number;
  maxHeight: number;
}

/** Which component offers which action. New objects only need the component. */
export const RULES: Record<string, Rule> = {
  edible: { action: 'eat', stand: 'beside', reach: 0.24, maxHeight: 0.14 },
  drinkable: { action: 'drink', stand: 'beside', reach: 0.24, maxHeight: 0.2 },
  toilet: { action: 'toilet', stand: 'on', reach: 0.34, maxHeight: 0.14 },
  sleepable: { action: 'sleep', stand: 'on', reach: 0.05, maxHeight: 0.12 },
  friendly: { action: 'pet', stand: 'beside', reach: 0.55, maxHeight: 0.35 },
  bin: { action: 'bin', stand: 'beside', reach: 0.3, maxHeight: 0.35 },
  scratchable: { action: 'scratch', stand: 'beside', reach: 0.26, maxHeight: 0.15 },
};

const local = new THREE.Vector3();
const world = new THREE.Vector3();
const inverse = new THREE.Matrix4();

/** Point of a component's area that is nearest to `from`, in world space. */
export function nearestSpot(entity: Entity, component: ComponentDef, from: Vec3): THREE.Vector3 {
  const [x, y, z] = (component.at as number[] | undefined) ?? [0, 0, 0];
  const [w, d] = (component.size as number[] | undefined) ?? [0, 0];
  entity.root.updateWorldMatrix(true, false);
  local.set(from.x, from.y, from.z).applyMatrix4(inverse.copy(entity.root.matrixWorld).invert());
  const far = component.round ? Math.hypot(local.x - x!, local.z - z!) : 0;
  if (component.round) {
    const k = Math.min(1, w! / 2 / Math.max(far, 1e-6));
    world.set(x! + (local.x - x!) * k, y!, z! + (local.z - z!) * k);
  } else world.set(
    THREE.MathUtils.clamp(local.x, x! - w! / 2, x! + w! / 2), y!,
    THREE.MathUtils.clamp(local.z, z! - d! / 2, z! + d! / 2),
  );
  return entity.root.localToWorld(world).clone();
}

/** The best thing the cat could use right now, by distance and by how directly it faces it. */
export function findTarget(
  world: World, feet: Vec3, heading: number, nose: number, usable: (target: Target) => boolean = () => true,
): Target | null {
  let best: Target | null = null;
  const ahead = { x: feet.x + Math.sin(heading) * nose, y: feet.y, z: feet.z + Math.cos(heading) * nose };
  for (const entity of world.all()) {
    for (const component of entity.components) {
      const rule = RULES[component.type];
      if (!rule) continue;
      const from = rule.stand === 'on' ? feet : ahead;
      const spot = nearestSpot(entity, component, from);
      const distance = Math.hypot(spot.x - from.x, spot.z - from.z);
      if (distance > rule.reach || Math.abs(spot.y - feet.y) > rule.maxHeight) continue;
      const away = Math.atan2(spot.x - feet.x, spot.z - feet.z) - heading;
      const facing = rule.stand === 'on' ? 1 : Math.cos(away);
      if (facing < 0.2) continue;
      const score = facing - distance * 3 - (rule.action === 'sleep' ? 0.5 : 0);
      if (best && score <= best.score) continue;
      const target = { action: rule.action, entity, component, spot, score };
      if (usable(target)) best = target;
    }
  }
  return best;
}

/** Nearest thing the cat could pick up. */
export function findItem(world: World, feet: Vec3, heading: number, nose: number, reach: number): Entity | null {
  const x = feet.x + Math.sin(heading) * nose * 0.7;
  const z = feet.z + Math.cos(heading) * nose * 0.7;
  let best: Entity | null = null;
  let nearest = reach;
  for (const entity of world.all()) {
    if (!entity.components.some((c) => c.type === 'carryable')) continue;
    const at = entity.body.translation();
    const distance = Math.hypot(at.x - x, at.z - z);
    if (distance < nearest && Math.abs(at.y - feet.y) < 0.3) [best, nearest] = [entity, distance];
  }
  return best;
}
