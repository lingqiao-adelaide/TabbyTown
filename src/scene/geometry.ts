import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Box } from './structures/describe';
import type { PartDef, Vec3Tuple } from './schema';

/** Box whose texture coordinates are in metres, so patterns keep real scale. */
export function boxGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.getAttribute('uv');
  const faces: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  faces.forEach(([su, sv], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  });
  return geometry;
}

/** Texture coordinates in metres, taken from whichever side each corner faces most. */
function projectUv<T extends THREE.BufferGeometry>(geometry: T): T {
  const p = geometry.getAttribute('position');
  const n = geometry.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (y >= x && y >= z) uv.set([p.getX(i), p.getZ(i)], i * 2);
    else if (x >= z) uv.set([p.getZ(i), p.getY(i)], i * 2);
    else uv.set([p.getX(i), p.getY(i)], i * 2);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

/** Scales wrap-around texture coordinates to metres. */
function wrapUv<T extends THREE.BufferGeometry>(geometry: T, around: number, height: number): T {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * height);
  return geometry;
}

export function partGeometry(part: PartDef): THREE.BufferGeometry {
  const [x, y, z] = part.size;
  switch (part.shape) {
    case 'box':
      return boxGeometry(x, y, z);
    case 'rounded':
      return projectUv(new RoundedBoxGeometry(x, y, z, 4, Math.min(part.radius ?? 0.03, x / 2, y / 2, z / 2)));
    case 'cylinder':
      return wrapUv(new THREE.CylinderGeometry(x / 2, x / 2, y, 28), Math.PI * x, y);
    case 'sign':
      return new THREE.PlaneGeometry(x, y);
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 24, 16).scale(x, y, z);
    case 'lathe': {
      const points = (part.profile ?? []).map(([r, h]) => new THREE.Vector2(r, h - y / 2));
      return wrapUv(new THREE.LatheGeometry(points, 40), Math.PI * x, y);
    }
  }
}

export const partTurn = ({ turn = [0, 0, 0] }: PartDef): THREE.Quaternion =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...(turn.map(THREE.MathUtils.degToRad) as Vec3Tuple)));

/** Joins parts that share a material, so a house of 300 boxes draws like a handful. */
export function joinParts(parts: PartDef[]): THREE.BufferGeometry {
  const pieces = parts.map((part) => {
    const g = partGeometry(part);
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...part.at), partTurn(part), new THREE.Vector3(1, 1, 1)));
  });
  const joined = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  return joined;
}

/** Joins the boxes of a wall or slab the same way. A box may have a different material on each side. */
export function joinBoxes(boxes: Box[]): { geometry: THREE.BufferGeometry; material: THREE.Material; clear: boolean }[] {
  const groups = new Map<string, { material: THREE.Material; clear: boolean; pieces: THREE.BufferGeometry[] }>();
  const at = new THREE.Vector3();
  const straight = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  for (const box of boxes) {
    const place = new THREE.Matrix4().compose(at.set(...box.at), box.turn ?? straight, one);
    const sides = Array.isArray(box.material) ? box.material : null;
    for (const material of new Set(sides ?? [box.material as THREE.Material])) {
      const piece = boxGeometry(...box.size).applyMatrix4(place);
      if (sides) {
        const index = [...piece.index!.array]; // six corners for each of the six sides
        piece.setIndex(index.filter((_, i) => sides[Math.floor(i / 6)] === material));
      }
      const key = `${material.uuid}|${box.clear ?? false}`;
      const group = groups.get(key) ?? { material, clear: box.clear ?? false, pieces: [] };
      group.pieces.push(piece);
      groups.set(key, group);
    }
  }
  return [...groups.values()].map(({ material, clear, pieces }) => {
    const geometry = mergeGeometries(pieces);
    pieces.forEach((g) => g.dispose());
    return { geometry, material, clear };
  });
}
