import * as THREE from 'three';
import type { RoofDef, Vec3Tuple } from '../schema';

export interface Box {
  size: Vec3Tuple;
  at: Vec3Tuple;
  material: THREE.Material | THREE.Material[];
  turn?: THREE.Quaternion;
  /** See-through, so it casts no shadow. */
  clear?: boolean;
  /** False for trim that should not collide. */
  solid?: boolean;
}

export interface Description {
  position: Vec3Tuple;
  degrees: number;
  boxes: Box[];
  extra?: THREE.Object3D[];
}

const THICK = 0.1;
const OVERHANG = 0.35;

/** Two sloping slabs plus triangular walls under them. */
export function describeRoof(def: RoofDef, material: THREE.Material, gable: THREE.Material): Description {
  const [x0, z0, x1, z1] = def.area;
  const alongX = def.ridge === 'x';
  const length = alongX ? x1 - x0 : z1 - z0;
  const span = (alongX ? z1 - z0 : x1 - x0) / 2;
  const slope = Math.atan2(def.height, span);
  const run = Math.hypot(span, def.height) + THICK * 0.5;
  // Built with the ridge along local X, then turned if needed.
  const boxes = [1, -1].map((side): Box => ({
    size: [length, THICK, run],
    at: [0, def.height / 2 + THICK / 2, (side * span) / 2],
    turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), side * slope),
    material,
  }));
  const inner = span - OVERHANG;
  const shape = new THREE.Shape([
    new THREE.Vector2(-inner, 0), new THREE.Vector2(inner, 0), new THREE.Vector2(0, def.height * (inner / span)),
  ]);
  const extra = [1, -1].map((end) => {
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }), gable);
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(end * (length / 2 - OVERHANG) - 0.06, def.height * (1 - inner / span) * 0.5, 0);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
  return {
    position: [(x0 + x1) / 2, def.base, (z0 + z1) / 2],
    degrees: alongX ? 0 : 90,
    boxes,
    extra,
  };
}
