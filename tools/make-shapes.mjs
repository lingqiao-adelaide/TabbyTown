/**
 * Works out which visible parts of every object stick out of its simple collision
 * shapes (table legs, armrests, cushions) and writes small boxes that cover them to
 * src/content/shapes.json. Run after adding or changing a prefab: npm run shapes
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createServer } from 'vite';

const TOLERANCE = 0.018; // how far something may stick out before it counts
/** How high up it matters: cats climb furniture, but not house fronts or thin branches. */
const topOf = (prefab) => (prefab.id === 'cafe.upstairs' ? 0 : prefab.building ? 0.7 : prefab.category === 'plants' ? 0.6 : 1.9);
const FLAT = 0.04; // rugs and mats

const vite = await createServer({ server: { middlewareMode: true, ws: false, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { createPrefabs } = await vite.ssrLoadModule('/src/content/index.ts');
const { placeModel } = await vite.ssrLoadModule('/src/scene/placeModel.ts');
const { partGeometry, partTurn } = await vite.ssrLoadModule('/src/scene/geometry.ts');

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register((parser) => {
    const get = parser.getDependency.bind(parser); // pictures need a browser and do not matter here
    parser.getDependency = (type, i) => (type === 'texture' ? Promise.resolve(new THREE.Texture()) : get(type, i));
    return { name: 'no-images' };
  });
const load = async (file) => {
  const path = `public/assets/models/${file}.glb`;
  if (!existsSync(path)) return null;
  const { buffer, byteOffset, byteLength } = readFileSync(path);
  return (await loader.parseAsync(buffer.slice(byteOffset, byteOffset + byteLength), '')).scene;
};

/** Everything drawn, as triangles in the object's own space. Leaves stay soft. */
async function surfaces(prefab) {
  const list = [];
  const add = (geometry, matrix) => list.push({ geometry, matrix });
  const model = prefab.model && placeModel(prefab.model, await load(prefab.model.file));
  if (model) {
    model.updateMatrixWorld(true);
    model.traverse((o) => o.isMesh && !(o.material.alphaTest > 0) && add(o.geometry, o.matrixWorld));
  } else if (!prefab.model) {
    for (const part of prefab.parts) {
      if (part.hidden || part.fill || part.shape === 'sign' || /leaf|hedge/.test(part.material)) continue;
      add(partGeometry(part), new THREE.Matrix4().compose(new THREE.Vector3(...part.at), partTurn(part), new THREE.Vector3(1, 1, 1)));
    }
  }
  return list;
}

/** Test for being inside one of the simple shapes, or as good as. */
function covered(parts) {
  const shapes = parts.filter((p) => p.solid !== false && p.shape !== 'sign').map((p) => ({
    p, at: new THREE.Vector3(...p.at), back: partTurn(p).invert(), half: new THREE.Vector3(...p.size).multiplyScalar(0.5),
  }));
  const v = new THREE.Vector3();
  return (point) => shapes.some(({ p, at, back, half }) => {
    v.copy(point).sub(at).applyQuaternion(back);
    if (p.shape === 'sphere') return v.length() < half.x + TOLERANCE;
    if (Math.abs(v.y) > half.y + TOLERANCE) return false;
    if (p.shape === 'cylinder' || p.shape === 'lathe') return Math.hypot(v.x, v.z) < half.x + TOLERANCE;
    return Math.abs(v.x) < half.x + TOLERANCE && Math.abs(v.z) < half.z + TOLERANCE;
  });
}

function pieces(list, isCovered, TOP) {
  if (!TOP) return [];
  // Big things are cut into bigger pieces.
  const all = new THREE.Box3();
  for (const { geometry, matrix } of list) {
    geometry.computeBoundingBox();
    all.union(geometry.boundingBox.clone().applyMatrix4(matrix));
  }
  const size = all.getSize(new THREE.Vector3());
  const CELL = THREE.MathUtils.clamp(Math.max(size.x, size.y, size.z) * 0.05, 0.05, 0.14);
  const cells = new Map();
  const [a, b, c, p] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  let height = 0;
  for (const { geometry, matrix } of list) {
    const position = geometry.getAttribute('position');
    const index = geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrix));
      if (Math.min(a.y, b.y, c.y) > TOP) continue;
      const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.025));
      for (let u = 0; u <= n; u++) {
        for (let w = 0; w <= n - u; w++) {
          p.set(0, 0, 0).addScaledVector(a, u / n).addScaledVector(b, w / n).addScaledVector(c, (n - u - w) / n);
          if (p.y > TOP || p.y < -0.05) continue;
          height = Math.max(height, p.y);
          const key = p.toArray().map((x) => Math.floor(x / CELL)).join();
          const cell = cells.get(key);
          if (cell && p.x >= cell[0] && p.y >= cell[1] && p.z >= cell[2] && p.x <= cell[3] && p.y <= cell[4] && p.z <= cell[5]) continue;
          if (isCovered(p)) continue;
          if (cell) [p.x, p.y, p.z].forEach((x, k) => { cell[k] = Math.min(cell[k], x); cell[k + 3] = Math.max(cell[k + 3], x); });
          else cells.set(key, [p.x, p.y, p.z, p.x, p.y, p.z]);
        }
      }
    }
  }
  return height < FLAT ? [] : [...cells.values()];
}

/** Joins neighbours that line up, so a table leg becomes one box instead of twelve. */
function join(boxes) {
  const slack = 0.02;
  for (let changed = true; changed;) {
    changed = false;
    for (const axis of [1, 0, 2]) {
      const others = [0, 1, 2].filter((k) => k !== axis);
      boxes.sort((m, n) => m[axis] - n[axis]);
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const [m, n] = [boxes[i], boxes[j]];
          if (n[axis] - m[axis + 3] > 0.025) break;
          if (!others.every((k) => Math.abs(m[k] - n[k]) < slack && Math.abs(m[k + 3] - n[k + 3]) < slack)) continue;
          for (let k = 0; k < 3; k++) { m[k] = Math.min(m[k], n[k]); m[k + 3] = Math.max(m[k + 3], n[k + 3]); }
          boxes.splice(j--, 1);
          changed = true;
        }
      }
    }
  }
  return boxes;
}

const out = {};
let total = 0;
for (const prefab of createPrefabs().list()) {
  if (prefab.body !== 'fixed') continue;
  const boxes = join(pieces(await surfaces(prefab), covered(prefab.parts), topOf(prefab)))
    .map(([x0, y0, z0, x1, y1, z1]) => {
      const size = [x1 - x0, y1 - y0, z1 - z0];
      return [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, ...size.map((s) => Math.max(s, 0.012))].map((v) => Math.round(v * 1000) / 1000);
    })
    .filter(([, , , w, h, d]) => Math.max(w, h, d) > 0.02);
  if (!boxes.length) continue;
  out[prefab.id] = boxes;
  total += boxes.length;
}
writeFileSync('src/content/shapes.json', `{\n${Object.entries(out).map(([id, b]) => `  ${JSON.stringify(id)}: ${JSON.stringify(b)}`).join(',\n')}\n}\n`);
console.log(`${Object.keys(out).length} objects, ${total} boxes. Most:`, Object.entries(out).map(([id, b]) => [id, b.length]).sort((x, y) => y[1] - x[1]).slice(0, 25).map((x) => x.join(' ')).join(', '));
await vite.close();
