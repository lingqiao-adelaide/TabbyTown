import { ITEMS } from '../config/items';
import { RUBBISH } from '../config/life';
import { Layer, RAPIER, seeing, type Physics, type Vec3 } from '../engine/Physics';
import type { Entity } from '../scene/Entity';
import type { World } from '../scene/World';

export const isRubbish = (prefab: string | null | undefined): boolean => !!prefab && !!ITEMS[prefab]?.rubbish;
const KINDS = Object.keys(ITEMS).filter(isRubbish);

/** Now and then somebody misses a bin: leaves things lying beside some of them, where no cat is looking. */
export class Rubbish {
  /** Whether this game does it, when playing together. */
  leads: () => boolean = () => true;
  /** For each bin, the seconds until it is looked at again. */
  private readonly waits = new Map<string, number>();
  private wait = 1;
  private count = 0;

  constructor(private readonly physics: Physics, private readonly world: World, private readonly cat: { feet: Vec3 }, private readonly random: () => number = Math.random) {}

  /** Another scene has other bins. */
  enter(): void {
    this.waits.clear();
  }

  simulate(dt: number): void {
    for (const [id, left] of this.waits) this.waits.set(id, left - dt);
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    if (!this.leads()) return;
    const all = [...this.world.all()];
    const lying = all.filter((e) => isRubbish(e.prefabId));
    for (const bin of all) {
      if (!bin.component('bin') || (this.waits.get(bin.id) ?? 0) > 0) continue;
      const { x, y, z } = bin.body.translation();
      const far = Math.hypot(x - this.cat.feet.x, z - this.cat.feet.z);
      if (far < RUBBISH.unseen || far > RUBBISH.within) continue;
      const [least, most] = RUBBISH.every;
      this.waits.set(bin.id, least + this.random() * (most - least));
      const near = lying.some((e) => Math.hypot(e.body.translation().x - x, e.body.translation().z - z) < 1.6);
      if (near || lying.length >= RUBBISH.most || this.random() > RUBBISH.chance) continue;
      for (let i = this.random() < 0.35 ? 2 : 1; i > 0; i--) {
        const thing = this.leave({ x, y, z });
        if (thing) lying.push(thing);
      }
    }
  }

  /** Puts something down on free ground beside a bin. */
  private leave({ x, y, z }: Vec3): Entity | null {
    for (let i = 0; i < 8; i++) {
      const [turn, away] = [this.random() * Math.PI * 2, 0.55 + this.random() * 0.35];
      const at = { x: x + Math.cos(turn) * away, y, z: z + Math.sin(turn) * away };
      const ray = new RAPIER.Ray({ ...at, y: y + 0.4 }, { x: 0, y: -1, z: 0 });
      const hit = this.physics.world.castRay(ray, 0.5, true, undefined, seeing(Layer.structure));
      // Not in the road, and with room for a cat to get at it.
      if (!hit || Math.abs(hit.timeOfImpact - 0.4) > 0.06) continue;
      if (this.physics.touchesBox({ ...at, y: y + 0.2 }, { x: 0.2, y: 0.14, z: 0.2 }, 0, Layer.structure | Layer.furniture | Layer.prop)) continue;
      return this.world.addObject({
        id: `rubbish-${Date.now().toString(36)}-${++this.count}`, prefab: KINDS[Math.floor(this.random() * KINDS.length)]!,
        position: [at.x, y + 0.03, at.z], rotation: Math.round(this.random() * 360),
      });
    }
    return null;
  }
}
