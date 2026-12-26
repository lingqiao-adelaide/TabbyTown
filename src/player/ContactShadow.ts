import * as THREE from 'three';
import { Layer, type Physics } from '../engine/Physics';

const REACH = 2;

/** Soft shadow under the cat. Grounds it indoors and shows where a jump will land. */
export class ContactShadow {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(private readonly physics: Physics) {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { strength: { value: 0 } },
      vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 p; uniform float strength; void main() { float d = max(0.0, 1.0 - length(p)); gl_FragColor = vec4(0.0, 0.0, 0.0, d * d * strength); }',
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.62).rotateX(-Math.PI / 2), material);
    this.mesh.renderOrder = 1;
  }

  update(cat: THREE.Object3D, opacity: number): void {
    const { x, y, z } = cat.position;
    const from = { x, y: y + 0.12, z };
    const gap = this.physics.castBall(from, { x: 0, y: -1, z: 0 }, 0.05, REACH, Layer.structure | Layer.furniture);
    this.mesh.visible = gap !== null && opacity > 0.05;
    if (gap === null) return;
    const height = Math.max(0, gap - 0.07);
    this.mesh.position.set(x, y - height + 0.006, z);
    this.mesh.rotation.y = cat.rotation.y;
    this.mesh.scale.setScalar(1 + height * 0.5);
    this.mesh.material.uniforms.strength!.value = (0.75 * opacity) / (1 + height * 1.5);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
