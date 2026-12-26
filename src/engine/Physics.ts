import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };

/** Collision layers. Queries choose which ones they care about. */
export const Layer = {
  structure: 1, // walls, floors, ceilings
  furniture: 2, // large fixed objects
  prop: 4, // small movable objects
  cat: 8,
  all: 0xffff,
} as const;

/** Packs membership and filter the way Rapier expects. */
export const groups = (member: number, filter: number = Layer.all): number =>
  ((member << 16) | filter) >>> 0;

/** Groups value for a query that only sees the given layers. */
export const seeing = (layers: number): number => groups(Layer.all, layers);

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 };

export class Physics {
  readonly world: RAPIER.World;

  private constructor(gravity: number, step: number) {
    this.world = new RAPIER.World({ x: 0, y: -gravity, z: 0 });
    this.world.timestep = step;
  }

  static async create(gravity: number, step: number): Promise<Physics> {
    await RAPIER.init();
    return new Physics(gravity, step);
  }

  step(): void {
    this.world.step();
  }

  /** Distance a ball can travel along a unit direction, or null if nothing is hit. */
  castBall(from: Vec3, dir: Vec3, radius: number, max: number, layers: number): number | null {
    return this.cast(from, dir, new RAPIER.Ball(radius), max, layers);
  }

  /** Same as castBall for an upright capsule spanning `low` to `high`. */
  castCapsule(
    at: { x: number; z: number }, low: number, high: number, dir: Vec3, radius: number, max: number, layers: number,
  ): number | null {
    const half = Math.max(0, (high - low) / 2 - radius);
    return this.cast({ x: at.x, y: (low + high) / 2, z: at.z }, dir, new RAPIER.Capsule(half, radius), max, layers);
  }

  private cast(from: Vec3, dir: Vec3, shape: RAPIER.Shape, max: number, layers: number): number | null {
    const hit = this.world.castShape(from, NO_ROTATION, dir, shape, 0, max, true, undefined, seeing(layers));
    return hit ? hit.time_of_impact : null;
  }

  /** Whether a ball at this point would touch anything on the given layers. */
  touchesBall(at: Vec3, radius: number, layers: number): boolean {
    return this.touches(at, NO_ROTATION, new RAPIER.Ball(radius), layers);
  }

  /** Same for a box of full `size`, turned by `heading` about the vertical. */
  touchesBox(at: Vec3, size: Vec3, heading: number, layers: number): boolean {
    const turn = { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) };
    return this.touches(at, turn, new RAPIER.Cuboid(size.x / 2, size.y / 2, size.z / 2), layers);
  }

  private touches(at: Vec3, turn: RAPIER.Rotation, shape: RAPIER.Shape, layers: number): boolean {
    return this.world.intersectionWithShape(at, turn, shape, undefined, seeing(layers)) !== null;
  }

  dispose(): void {
    this.world.free();
  }
}
