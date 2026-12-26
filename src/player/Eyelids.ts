import * as THREE from 'three';

const EYES = [-0.0203, 0.0203];
const RADIUS = 0.0117;
/** Turn of the lid when the eye is open (a relaxed look) and shut. */
const OPEN = -0.62;
const SHUT = 1.6;

/** Upper eyelids, which the model does not have: for blinking, sleeping and a calmer look. */
export class Eyelids {
  private readonly lids: THREE.Mesh[];
  private readonly material = new THREE.MeshStandardMaterial({ color: '#a8622a', roughness: 0.95 });
  private closed = 0;

  constructor(head: THREE.Object3D) {
    const dome = new THREE.SphereGeometry(RADIUS, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    this.lids = EYES.map((x) => {
      const lid = new THREE.Mesh(dome, this.material);
      lid.position.set(x, 0.0107, 0.0725);
      lid.rotation.order = 'YXZ';
      lid.rotation.y = Math.sign(x) * 0.3;
      head.add(lid);
      return lid;
    });
    this.close(0, 1);
  }

  /** `amount` runs from 0 (open) to 1 (shut). */
  close(amount: number, dt: number): void {
    this.closed = THREE.MathUtils.damp(this.closed, amount, 22, dt);
    for (const lid of this.lids) lid.rotation.x = THREE.MathUtils.lerp(OPEN, SHUT, this.closed);
  }

  setColour(colour: string): void {
    this.material.color.set(colour);
  }

  setVisible(visible: boolean): void {
    this.lids.forEach((lid) => (lid.visible = visible));
  }
}
