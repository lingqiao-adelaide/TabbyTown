import * as THREE from 'three';
import type { ModelDef } from './schema';

/** Prepares a loaded model for a prefab: picks pieces, scales, centres, adds shadows. */
export function placeModel(def: ModelDef, source: THREE.Object3D | null): THREE.Object3D | null {
  if (!source) return null;
  if (def.nodes) {
    const wanted = new Set(def.nodes);
    const unwanted: THREE.Object3D[] = [];
    source.children.forEach((child) => !wanted.has(child.name) && unwanted.push(child));
    source.remove(...unwanted);
  }
  for (const [name, by] of Object.entries(def.shift ?? {})) {
    const piece = source.children.find((child) => child.name === name);
    piece?.position.add(new THREE.Vector3(...by));
  }
  source.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    o.userData.shared = true;
    // Leaves let light through, so lift them out of near-black shade once.
    const material = o.material as THREE.MeshStandardMaterial;
    if (material.alphaTest > 0 && !material.userData.leafy) {
      material.userData.leafy = true;
      material.color.multiplyScalar(1.7);
      material.side = THREE.DoubleSide;
      material.metalness = 0;
    }
  });
  const holder = new THREE.Group();
  holder.add(source);
  source.scale.multiplyScalar(def.scale ?? 1);
  source.rotation.y += THREE.MathUtils.degToRad(def.rotation ?? 0);
  if (def.center) {
    source.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(source);
    source.position.x -= (box.min.x + box.max.x) / 2;
    source.position.z -= (box.min.z + box.max.z) / 2;
    source.position.y -= box.min.y;
  }
  return holder;
}
