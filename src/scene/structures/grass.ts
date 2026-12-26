import * as THREE from 'three';
import type { Area, GrassDef } from '../schema';

const CHUNK = 3;
const BLADES = 7;

/** One uniform drives the wind for every patch of grass. */
export const wind = { value: 0 };

/** A small clump of curved blades. Colour darkens toward the root. */
function tuft(height: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let b = 0; b < BLADES; b++) {
    const a = b * 2.4;
    const r = 0.012 + (b % 3) * 0.014;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = height * (0.65 + ((b * 37) % 10) / 20);
    const w = 0.0028;
    const lean = h * 0.45;
    const i = pos.length / 3;
    const [sx, sz] = [-Math.sin(a) * w, Math.cos(a) * w];
    pos.push(x - sx, 0, z - sz, x + sx, 0, z + sz);
    pos.push(x - sx * 0.8 + Math.cos(a) * lean * 0.3, h * 0.6, z - sz * 0.8 + Math.sin(a) * lean * 0.3);
    pos.push(x + sx * 0.8 + Math.cos(a) * lean * 0.3, h * 0.6, z + sz * 0.8 + Math.sin(a) * lean * 0.3);
    pos.push(x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
    for (const shade of [0.45, 0.45, 0.85, 0.85, 1.15]) col.push(shade, shade, shade);
    idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // Upright normals light the blades like the lawn below them.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

let shared: THREE.MeshStandardMaterial | null = null;
function bladeMaterial(): THREE.MeshStandardMaterial {
  if (shared) return shared;
  shared = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.55, side: THREE.DoubleSide });
  shared.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = `uniform float uWind;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 rootAt = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float sway = sin(uWind * 1.7 + rootAt.x * 1.3 + rootAt.z * 0.9) + 0.4 * sin(uWind * 4.1 + rootAt.x * 5.0);
      transformed.x += sway * position.y * 0.14;`,
    ).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
    // Keep the back of each blade lit like the front.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
  };
  return shared;
}

const inside = (x: number, z: number, [x0, z0, x1, z1]: Area) => x > x0 && x < x1 && z > z0 && z < z1;

/** Grass blades over an area, split into chunks so off-screen ones are skipped. */
export function buildGrass(def: GrassDef): THREE.Group {
  const root = new THREE.Group();
  const [x0, z0, x1, z1] = def.area;
  const geometry = tuft(def.height);
  const matrix = new THREE.Matrix4();
  const spin = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  let seed = 1;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

  for (let cx = x0; cx < x1; cx += CHUNK) {
    for (let cz = z0; cz < z1; cz += CHUNK) {
      const w = Math.min(CHUNK, x1 - cx);
      const d = Math.min(CHUNK, z1 - cz);
      const spots: [number, number][] = [];
      for (let i = 0; i < w * d * def.density; i++) {
        const x = cx + random() * w;
        const z = cz + random() * d;
        if (!def.holes?.some((hole) => inside(x, z, hole))) spots.push([x, z]);
      }
      if (!spots.length) continue;
      const mesh = new THREE.InstancedMesh(geometry, bladeMaterial(), spots.length);
      spots.forEach(([x, z], i) => {
        const patch = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 2);
        const size = 0.7 + random() * 0.5 + patch * 0.25;
        spin.setFromAxisAngle(up, random() * Math.PI * 2);
        mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(x, 0, z), spin, new THREE.Vector3(size, size, size)));
        mesh.setColorAt(i, color.setHSL(0.225 + random() * 0.035 - patch * 0.012, 0.55 + random() * 0.15, 0.13 + random() * 0.07));
      });
      mesh.receiveShadow = true;
      mesh.userData.range = 26; // too fine to see from further away
      mesh.computeBoundingSphere();
      root.add(mesh);
    }
  }
  return root;
}
