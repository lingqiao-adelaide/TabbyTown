import * as THREE from 'three';
import type { CatSlot } from './CatView';

/** Keeps at most one thing in each slot of the cat, and frees it when it changes. */
export class Holder {
  private readonly things = new Map<CatSlot, THREE.Object3D>();

  set(slot: CatSlot, thing: THREE.Object3D | null, bone: THREE.Object3D, at: [number, number, number]): void {
    const old = this.things.get(slot);
    if (old) {
      old.removeFromParent();
      old.traverse((o) => o instanceof THREE.Mesh && !o.userData.shared && o.geometry.dispose());
      this.things.delete(slot);
    }
    if (!thing) return;
    const box = new THREE.Box3().setFromObject(thing);
    const size = box.getSize(new THREE.Vector3());
    if (slot === 'mouth') {
      // Hold it across the mouth by its middle, long side to the sides.
      const centre = box.getCenter(new THREE.Vector3());
      thing.children.forEach((c) => c.position.sub(centre));
      thing.rotation.y = size.z > size.x ? Math.PI / 2 : 0;
      thing.position.set(at[0], at[1] - Math.max(0, size.y / 2 - 0.012), at[2]);
    } else {
      thing.position.set(...at);
    }
    bone.add(thing);
    this.things.set(slot, thing);
  }

  setVisible(visible: boolean): void {
    this.things.forEach((t) => (t.visible = visible));
  }
}
