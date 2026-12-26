import * as THREE from 'three';
import type { Vec3 } from '../engine/Physics';

const SECONDS = 0.5;

/** Something flying through the air in an arc, and gone where it lands. */
export class Toss {
  readonly root = new THREE.Group();
  private flights: { thing: THREE.Object3D; from: Vec3; to: Vec3; time: number }[] = [];

  /** `landed` is called when it arrives. */
  constructor(private readonly landed: () => void) {}

  start(thing: THREE.Object3D, from: Vec3, to: Vec3): void {
    this.root.add(thing);
    this.flights.push({ thing, from, to, time: 0 });
    this.update(0);
  }

  update(dt: number): void {
    this.flights = this.flights.filter((flight) => {
      const { thing, from, to } = flight;
      const t = (flight.time += dt) / SECONDS;
      if (t >= 1) {
        this.root.remove(thing);
        this.landed();
        return false;
      }
      const up = Math.max(from.y, to.y) + 0.22;
      const mid = 2 * up - (from.y + to.y) / 2;
      const y = (1 - t) ** 2 * from.y + 2 * t * (1 - t) * mid + t * t * to.y;
      thing.position.set(from.x + (to.x - from.x) * t, y, from.z + (to.z - from.z) * t);
      thing.rotation.set(t * 7, t * 4, 0);
      return true;
    });
  }
}
