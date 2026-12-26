import * as THREE from 'three';
import type { Vec3 } from '../engine/Physics';

/** Length of a link along the chain. Every other one is turned on its side. */
const LINK = 0.052;
const THICK = 0.0105;
const ROUNDS = 26;
/** A sudden pull takes more. */
const MOST_ROUNDS = 90;
const GRAVITY = 9.8;

/** An iron chain between a ring in the ground and a collar. It lies on the ground until it is pulled tight. */
export class Chain {
  readonly mesh: THREE.InstancedMesh;
  private readonly at: Float32Array;
  private readonly before: Float32Array;
  private readonly count: number;
  private readonly gap: number;
  private laid = false;
  private rest = 0;
  private readonly a = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly roll = new THREE.Quaternion();
  private readonly matrix = new THREE.Matrix4();
  private readonly one = new THREE.Vector3(1, 1, 1);

  /** `keepOut` are boxes [x0, z0, x1, z1] that the chain lies round. */
  constructor(length: number, private readonly ground: number, private readonly keepOut: readonly (readonly number[])[] = []) {
    // One point for every two links.
    this.count = Math.ceil(length / (LINK * 2)) + 1;
    this.gap = length / (this.count - 1);
    this.at = new Float32Array(this.count * 3);
    this.before = new Float32Array(this.count * 3);
    const link = new THREE.TorusGeometry(LINK * 0.42, THICK / 2, 5, 10).scale(1.5, 0.82, 1);
    const iron = new THREE.MeshStandardMaterial({ color: '#8b8d90', roughness: 0.42, metalness: 0.85 });
    this.mesh = new THREE.InstancedMesh(link, iron, (this.count - 1) * 2);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  update(dt: number, from: Vec3, to: Vec3): void {
    const { at, before, count, gap } = this;
    if (!this.laid || Math.hypot(at[(count - 1) * 3]! - to.x, at[(count - 1) * 3 + 2]! - to.z) > 2) this.lay(from, to);
    const moved = Math.hypot(at[(count - 1) * 3]! - to.x, at[(count - 1) * 3 + 1]! - to.y, at[(count - 1) * 3 + 2]! - to.z);
    this.rest = moved > 0.0008 ? 0 : this.rest + dt;
    if (this.rest > 2.5 || dt <= 0) return; // it has come to lie still
    const step = Math.min(dt, 1 / 30);
    for (let i = 1; i < count - 1; i++) {
      const k = i * 3;
      const low = at[k + 1]! <= this.ground + THICK;
      // The ground holds on to it; in the air it swings.
      const keep = low ? 0.72 : 0.97;
      for (let j = 0; j < 3; j++) {
        const now = at[k + j]!;
        at[k + j] = now + (now - before[k + j]!) * keep - (j === 1 ? GRAVITY * step * step : 0);
        before[k + j] = now;
      }
    }
    // Held over a box, the collar's end hangs down into it: that box does not count.
    const boxes = (this.keepOut as readonly [number, number, number, number][]).filter(([x0, z0, x1, z1]) => to.x < x0 || to.x > x1 || to.z < z0 || to.z > z1);
    const fix = (i: number, p: Vec3) => at.set([p.x, p.y, p.z], i * 3);
    for (let round = 0; round < ROUNDS || (round < MOST_ROUNDS && this.stretch > 1.1); round++) {
      fix(0, from);
      fix(count - 1, to);
      for (let n = 0; n < count - 1; n++) {
        // To and fro, so that a pull travels along the whole chain.
        const i = (round % 2 ? count - 2 - n : n) * 3;
        const [dx, dy, dz] = [at[i + 3]! - at[i]!, at[i + 4]! - at[i + 1]!, at[i + 5]! - at[i + 2]!];
        const far = Math.hypot(dx, dy, dz) || 1e-6;
        if (far <= gap) continue; // slack: links only pull
        const by = ((far - gap) / far) * 0.5;
        const [first, last] = [i === 0, i === (count - 2) * 3];
        const [s, e] = [first ? 0 : last ? 2 * by : by, last ? 0 : first ? 2 * by : by];
        for (const [j, d] of [dx, dy, dz].entries()) {
          at[i + j]! += d * s;
          at[i + 3 + j]! -= d * e;
        }
      }
      for (let i = 1; i < count - 1; i++) {
        const k = i * 3;
        at[k + 1] = Math.max(at[k + 1]!, this.ground + THICK * 0.6);
        for (const [x0, z0, x1, z1] of boxes) {
          const [x, z] = [at[k]!, at[k + 2]!];
          if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
          const out = [x - x0, x1 - x, z - z0, z1 - z];
          const side = out.indexOf(Math.min(...out));
          if (side < 2) at[k] = side ? x1 : x0;
          else at[k + 2] = side === 3 ? z1 : z0;
        }
      }
    }
    fix(0, from);
    fix(count - 1, to);
    this.draw();
  }

  /** In loose bends from one end to the other. */
  private lay(from: Vec3, to: Vec3): void {
    const { count } = this;
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const far = Math.hypot(dx, dz) || 1;
    const spare = Math.sqrt(Math.max(0, (this.gap * (count - 1)) ** 2 - far ** 2)) * 0.28;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const aside = Math.sin(t * Math.PI * 2) * spare * Math.sin(t * Math.PI);
      this.at.set([from.x + dx * t - (dz / far) * aside, this.ground + THICK, from.z + dz * t + (dx / far) * aside], i * 3);
    }
    this.before.set(this.at);
    this.laid = true;
    this.rest = 0;
  }

  private draw(): void {
    const { at, a, along, turn, roll, matrix } = this;
    for (let i = 0; i < this.count - 1; i++) {
      const k = i * 3;
      along.set(at[k + 3]! - at[k]!, at[k + 4]! - at[k + 1]!, at[k + 5]! - at[k + 2]!);
      const far = along.length();
      if (far > 1e-5) along.divideScalar(far);
      else along.set(1, 0, 0);
      turn.setFromUnitVectors(X, along);
      for (const half of [0, 1]) {
        a.set(at[k]!, at[k + 1]!, at[k + 2]!).addScaledVector(along, far * (0.25 + half * 0.5));
        roll.setFromAxisAngle(X, half ? 1.25 : 0.32);
        this.mesh.setMatrixAt(i * 2 + half, matrix.compose(a, roll.premultiply(turn), this.one));
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Whether any part of it is longer than it can be, for tests. */
  get stretch(): number {
    let most = 0;
    for (let i = 0; i < this.count - 1; i++) {
      const k = i * 3;
      most = Math.max(most, Math.hypot(this.at[k + 3]! - this.at[k]!, this.at[k + 4]! - this.at[k + 1]!, this.at[k + 5]! - this.at[k + 2]!) / this.gap);
    }
    return most;
  }
}
const X = new THREE.Vector3(1, 0, 0);
