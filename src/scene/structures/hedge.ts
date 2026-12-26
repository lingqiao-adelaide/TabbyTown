import * as THREE from 'three';
import type { HedgeDef } from '../schema';
import { wallLength } from './wall';

export const HEDGE_THICKNESS = 0.7;
const CHUNK = 4;
const PER_SQUARE_METRE = 120;
/** Beyond this many metres only the solid core is drawn. */
const LEAF_RANGE = 24;

/** A sprig: a few folded leaves pointing out along +Z. */
function sprig(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  for (let leaf = 0; leaf < 5; leaf++) {
    turn.setFromEuler(new THREE.Euler(Math.sin(leaf * 2.4) * 0.9, Math.cos(leaf * 2.4) * 0.9, leaf * 1.3));
    const i = pos.length / 3;
    const long = 0.05 + (leaf % 3) * 0.008;
    for (const [x, y, z] of [[0, 0, 0], [-0.016, 0.006, long * 0.5], [0.016, 0.006, long * 0.5], [0, -0.004, long]] as const) {
      v.set(x, y, z).applyQuaternion(turn);
      pos.push(v.x + Math.sin(leaf * 1.9) * 0.035, v.y + Math.cos(leaf * 1.9) * 0.035, v.z);
    }
    for (const shade of [0.55, 0.95, 0.95, 1.2]) col.push(shade, shade, shade);
    idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let leaves: { geometry: THREE.BufferGeometry; material: THREE.Material } | null = null;

/** Leaves over both sides, the top and the ends of a box that starts at the origin and runs along +X. */
export function buildHedgeLeaves(def: HedgeDef): THREE.Object3D[] {
  leaves ??= {
    geometry: sprig(),
    material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.8 }),
  };
  const length = wallLength(def);
  const half = (def.thickness ?? HEDGE_THICKNESS) / 2;
  let seed = 7;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const chunks: THREE.Object3D[] = [];
  const [matrix, spin, roll, color, forward] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Color(), new THREE.Vector3(0, 0, 1)];
  for (let x0 = 0; x0 < length; x0 += CHUNK) {
    const w = Math.min(CHUNK, length - x0);
    const faces: [area: number, place: () => [THREE.Vector3, THREE.Vector3]][] = [
      [w * def.height, () => [new THREE.Vector3(x0 + random() * w, random() * def.height, half), new THREE.Vector3(0, 0, 1)]],
      [w * def.height, () => [new THREE.Vector3(x0 + random() * w, random() * def.height, -half), new THREE.Vector3(0, 0, -1)]],
      [w * half * 2, () => [new THREE.Vector3(x0 + random() * w, def.height, (random() * 2 - 1) * half), new THREE.Vector3(0, 1, 0)]],
    ];
    if (x0 === 0) faces.push([half * 2 * def.height, () => [new THREE.Vector3(0, random() * def.height, (random() * 2 - 1) * half), new THREE.Vector3(-1, 0, 0)]]);
    if (x0 + w >= length) faces.push([half * 2 * def.height, () => [new THREE.Vector3(length, random() * def.height, (random() * 2 - 1) * half), new THREE.Vector3(1, 0, 0)]]);
    const spots = faces.flatMap(([area, place]) => Array.from({ length: Math.round(area * PER_SQUARE_METRE) }, place));
    const mesh = new THREE.InstancedMesh(leaves.geometry, leaves.material, spots.length);
    spots.forEach(([at, out], i) => {
      out.x += (random() - 0.5) * 0.7;
      out.y += (random() - 0.3) * 0.7;
      out.z += (random() - 0.5) * 0.7;
      spin.setFromUnitVectors(forward, out.normalize()).multiply(roll.setFromAxisAngle(forward, random() * 6.3));
      const size = 0.9 + random() * 0.7;
      mesh.setMatrixAt(i, matrix.compose(at, spin, new THREE.Vector3(size, size, size)));
      mesh.setColorAt(i, color.setHSL(0.27 + random() * 0.05, 0.42 + random() * 0.15, 0.13 + random() * 0.09));
    });
    mesh.receiveShadow = true;
    mesh.userData.shared = true; // every hedge uses the same leaves
    mesh.userData.range = LEAF_RANGE;
    mesh.computeBoundingSphere();
    chunks.push(mesh);
  }
  return chunks;
}
