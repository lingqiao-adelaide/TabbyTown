/**
 * Makes a film-quality tree light enough for a game: keeps a random share of
 * its leaves (enlarged to fill the gaps) and simplifies trunk and branches.
 * Usage: node tools/thin-foliage.mjs in.glb out.glb <share of leaves> <branch ratio>
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [input, output, leafShare, branchRatio] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);

/** Decodes positions to plain floats, which everything below works on. */
function positionsOf(prim) {
  const accessor = prim.getAttribute('POSITION');
  const out = new Float32Array(accessor.getCount() * 3);
  for (let i = 0, v = [0, 0, 0]; i < accessor.getCount(); i++) out.set(accessor.getElement(i, v), i * 3);
  accessor.setArray(out).setNormalized(false);
  return out;
}

for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const material = prim.getMaterial();
    const index = new Uint32Array(prim.getIndices().getArray());
    const pos = positionsOf(prim);
    const count = pos.length / 3;
    let kept;
    if (/lea[fv]/.test(material.getName())) {
      // Vertices joined by triangles form one leaf.
      const parent = Uint32Array.from({ length: count }, (_, i) => i);
      const find = (a) => {
        while (parent[a] !== a) a = parent[a] = parent[parent[a]];
        return a;
      };
      for (let i = 0; i < index.length; i += 3) {
        const a = find(index[i]);
        parent[find(index[i + 1])] = a;
        parent[find(index[i + 2])] = a;
      }
      const share = Number(leafShare);
      const keep = (root) => ((Math.imul(root + 1, 2654435761) >>> 0) / 2 ** 32) < share;
      const grow = Math.min(3, Math.sqrt(0.75 / share));
      const centre = new Map();
      for (let i = 0; i < count; i++) {
        const root = find(i);
        if (!keep(root)) continue;
        const c = centre.get(root) ?? centre.set(root, [0, 0, 0, 0]).get(root);
        for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k];
        c[3]++;
      }
      for (let i = 0; i < count; i++) {
        const c = centre.get(find(i));
        if (c) for (let k = 0; k < 3; k++) pos[i * 3 + k] = c[k] / c[3] + (pos[i * 3 + k] - c[k] / c[3]) * grow;
      }
      kept = [];
      for (let i = 0; i < index.length; i += 3) if (centre.has(find(index[i]))) kept.push(index[i], index[i + 1], index[i + 2]);
      material.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true);
      console.log(`${material.getName()}: ${centre.size} leaves kept, enlarged ${grow.toFixed(2)}x`);
    } else {
      const target = Math.floor((index.length / 3) * Number(branchRatio)) * 3;
      [kept] = MeshoptSimplifier.simplifySloppy(index, pos, 3, null, target, 0.02);
      console.log(`${material.getName()}: ${index.length / 3} to ${kept.length / 3} triangles`);
    }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(kept)).setBuffer(doc.getRoot().listBuffers()[0]));
    compactPrimitive(prim);
  }
}
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(output, doc);
