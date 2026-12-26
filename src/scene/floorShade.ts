import * as THREE from 'three';
import type { PartDef } from './schema';

const MARGIN = 0.16;
let material: THREE.ShaderMaterial | null = null;

/**
 * Soft darkness under indoor furniture, where little light reaches. It belongs
 * to the object, so it follows when a player moves the furniture later.
 */
export function floorShade(parts: PartDef[]): THREE.Mesh | null {
  const solid = parts.filter((p) => p.solid !== false && p.shape !== 'sign');
  const top = Math.max(0, ...solid.map((p) => p.at[1] + p.size[1] / 2));
  if (top < 0.1) return null; // rugs and mats lie flat
  const box = new THREE.Box2();
  let covered = 0;
  for (const { at: [x, y, z], size: [w, h, d] } of solid) {
    box.expandByPoint(new THREE.Vector2(x - w / 2, z - d / 2));
    box.expandByPoint(new THREE.Vector2(x + w / 2, z + d / 2));
    if (y - h / 2 < 0.25) covered = Math.max(covered, w * d);
  }
  const size = box.getSize(new THREE.Vector2());
  const centre = box.getCenter(new THREE.Vector2());
  // Things that sit low hide more light than a table on thin legs.
  const strength = covered > size.x * size.y * 0.4 ? 0.62 : 0.3;

  material ??= new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    vertexShader: `
      attribute vec3 shade; varying vec2 p; varying vec3 s;
      void main() { p = position.xz; s = shade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 p; varying vec3 s;
      void main() {
        vec2 q = abs(p) - s.xy;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float a = 1.0 - smoothstep(-${(MARGIN * 0.9).toFixed(3)}, ${MARGIN.toFixed(3)}, d);
        gl_FragColor = vec4(0.05, 0.03, 0.02, a * s.z);
      }`,
  });
  const geometry = new THREE.PlaneGeometry(size.x + MARGIN * 2, size.y + MARGIN * 2).rotateX(-Math.PI / 2);
  const data = new Float32Array(12);
  for (let i = 0; i < 4; i++) data.set([size.x / 2, size.y / 2, strength], i * 3);
  geometry.setAttribute('shade', new THREE.BufferAttribute(data, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(centre.x, 0.005, centre.y);
  mesh.renderOrder = 1;
  return mesh;
}
