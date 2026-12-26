import * as THREE from 'three';

const DROPS = 130;
const SECONDS = 1.1;

/** Drops that fly up where something falls into the water. */
export class Splash {
  readonly mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.0045, 6, 5), new THREE.MeshStandardMaterial({ color: '#dcebef', roughness: 0.05, transparent: true, opacity: 0.65 }), DROPS,
  );
  private time = SECONDS;
  private readonly at = new THREE.Vector3();
  private readonly speeds = Array.from({ length: DROPS }, () => new THREE.Vector3());
  private readonly place = new THREE.Matrix4();

  constructor() {
    this.mesh.visible = this.mesh.frustumCulled = false;
  }

  start({ x, y, z }: { x: number; y: number; z: number }): void {
    this.at.set(x, y, z);
    this.time = 0;
    for (const speed of this.speeds) {
      const turn = Math.random() * Math.PI * 2;
      const out = 0.3 + Math.random() * 0.9;
      speed.set(Math.cos(turn) * out, 1 + Math.random() * 2, Math.sin(turn) * out);
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.mesh.visible = this.time < SECONDS;
    if (!this.mesh.visible) return;
    const t = this.time;
    this.speeds.forEach((v, i) => {
      const y = v.y * t - 4.9 * t * t;
      const size = y < -0.02 ? 0 : 1 + (i % 3) * 0.4; // back in the water
      this.place.makeScale(size, size * 1.9, size).setPosition(this.at.x + v.x * t + Math.sign(v.x) * 0.08, this.at.y + y, this.at.z + v.z * t + Math.sign(v.z) * 0.08);
      this.mesh.setMatrixAt(i, this.place);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
