import * as THREE from 'three';

const CELL = 0.012;
const HALF = 34; // cells on each side of the middle
const SIDE = HALF * 2 + 1;
/** Fur is soft: a hand sinks into its tips but not to the skin. */
const FUR = 0.006;

/** A height map of the posed cat seen from above, so that hands can rest on it. */
export class Surface {
  private readonly points: number[] = [];
  private readonly heights = new Float32Array(SIDE * SIDE);
  private readonly middle = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  constructor(private readonly skin: THREE.SkinnedMesh) {
    // One point per small cube of the model is plenty and keeps this quick.
    const position = skin.geometry.getAttribute('position');
    const index = skin.geometry.getAttribute('skinIndex');
    const taken = new Set<string>();
    for (let i = 0; i < position.count; i++) {
      if (/^Tail|Paw|Pastern/.test(skin.skeleton.bones[index.getX(i)]!.name)) continue;
      const cube = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v / 0.011)).join();
      if (taken.has(cube)) continue;
      taken.add(cube);
      this.points.push(i);
    }
    this.heights.fill(-Infinity);
  }

  scan(): void {
    const { skin, at } = this;
    this.heights.fill(-Infinity);
    skin.getWorldPosition(this.middle);
    for (const i of this.points) {
      skin.getVertexPosition(i, at).applyMatrix4(skin.matrixWorld);
      const x = Math.round((at.x - this.middle.x) / CELL) + HALF;
      const z = Math.round((at.z - this.middle.z) / CELL) + HALF;
      // Spread over the neighbours, so there are no holes between points.
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const [cx, cz] = [x + dx, z + dz];
          if (cx < 0 || cz < 0 || cx >= SIDE || cz >= SIDE) continue;
          const cell = cz * SIDE + cx;
          this.heights[cell] = Math.max(this.heights[cell]!, at.y + FUR);
        }
      }
    }
  }

  topAt(x: number, z: number): number {
    return this.cell(Math.round((x - this.middle.x) / CELL) + HALF, Math.round((z - this.middle.z) / CELL) + HALF);
  }

  /** Distance from a point down to the fur, measured square to it. Negative inside, Infinity beside the cat. */
  gapAt(x: number, y: number, z: number): number {
    const fx = (x - this.middle.x) / CELL + HALF;
    const fz = (z - this.middle.z) / CELL + HALF;
    const [cx, cz] = [Math.floor(fx), Math.floor(fz)];
    const [u, v] = [fx - cx, fz - cz];
    const [h00, h10, h01, h11] = [this.cell(cx, cz), this.cell(cx + 1, cz), this.cell(cx, cz + 1), this.cell(cx + 1, cz + 1)];
    const top = (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v;
    if (!Number.isFinite(top)) {
      const nearest = this.topAt(x, z);
      return Number.isFinite(nearest) ? y - nearest : Infinity;
    }
    const slope = Math.min(2.5, Math.hypot(h10 - h00 + h11 - h01, h01 - h00 + h11 - h10) / (2 * CELL));
    return (y - top) / Math.hypot(1, slope);
  }

  private cell(cx: number, cz: number): number {
    return cx < 0 || cz < 0 || cx >= SIDE || cz >= SIDE ? -Infinity : this.heights[cz * SIDE + cx]!;
  }
}
