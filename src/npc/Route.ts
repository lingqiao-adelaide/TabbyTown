import type { Point2 } from '../scene/schema';

const STEP = 0.25;

export interface Place { x: number; z: number; heading: number }

/** A way for cars: a line through some points, with its corners made round. */
export class Route {
  readonly length: number;
  private readonly x: number[] = [];
  private readonly z: number[] = [];

  constructor(points: readonly Point2[], radius = 5) {
    const dense: Point2[] = [points[0]!];
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b, c] = [points[i - 1]!, points[i]!, points[i + 1]!];
      const [ab, bc] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])];
      const r = Math.min(radius, ab / 2, bc / 2);
      const [px, pz] = [b[0] + ((a[0] - b[0]) / ab) * r, b[1] + ((a[1] - b[1]) / ab) * r];
      const [qx, qz] = [b[0] + ((c[0] - b[0]) / bc) * r, b[1] + ((c[1] - b[1]) / bc) * r];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16;
        const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
        dense.push([px * u + b[0] * v + qx * w, pz * u + b[1] * v + qz * w]);
      }
    }
    dense.push(points.at(-1)!);
    let left = 0;
    let length = 0;
    for (let i = 1; i < dense.length; i++) {
      const [a, b] = [dense[i - 1]!, dense[i]!];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (; left <= long; left += STEP) {
        this.x.push(a[0] + ((b[0] - a[0]) * left) / (long || 1));
        this.z.push(a[1] + ((b[1] - a[1]) * left) / (long || 1));
      }
      left -= long;
      length += long;
    }
    this.length = Math.min(length, (this.x.length - 1) * STEP);
  }

  point(s: number): { x: number; z: number } {
    const at = Math.min(this.x.length - 1.001, Math.max(0, s / STEP));
    const i = Math.floor(at);
    const t = at - i;
    return { x: this.x[i]! + (this.x[i + 1]! - this.x[i]!) * t, z: this.z[i]! + (this.z[i + 1]! - this.z[i]!) * t };
  }

  /** Where a car is whose middle has come so far, standing with both axles on the line. */
  place(s: number, axle = 1.2): Place {
    const [f, r] = [this.point(s + axle), this.point(s - axle)];
    return { x: (f.x + r.x) / 2, z: (f.z + r.z) / 2, heading: Math.atan2(f.x - r.x, f.z - r.z) };
  }

  /** How sharply it bends, in radians per metre; more than 0 is to the left. */
  bend(s: number): number {
    const [a, b] = [this.place(s - 0.75), this.place(s + 0.75)];
    return Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)) / 1.5;
  }

  /** How far along the line is nearest to a point. */
  nearest(x: number, z: number): number {
    const far = this.x.map((px, i) => (px - x) ** 2 + (this.z[i]! - z) ** 2);
    return far.indexOf(Math.min(...far)) * STEP;
  }

  /** From where to where along it an area is crossed. */
  inside(area: readonly [number, number, number, number]): [number, number] | null {
    const within = this.x.flatMap((x, i) => (onRoad(area, { x, z: this.z[i]! }) ? [i * STEP] : []));
    return within.length ? [within[0]!, within.at(-1)!] : null;
  }
}

/** Whether something is in an area, or as near to it. */
export const onRoad = ([x0, z0, x1, z1]: readonly [number, number, number, number], { x, z }: { x: number; z: number }, margin = 0): boolean =>
  x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin;
