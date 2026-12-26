import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader, type GLTFLoaderPlugin } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../src/config/tuning';
import { createMaterials, createPrefabs, loadScene, sceneIds } from '../src/content';
import { Physics } from '../src/engine/Physics';
import { CatController, NO_INTENT, type CatIntent } from '../src/player/CatController';
import type { ObjectDef, SceneFile, StructureDef } from '../src/scene/schema';
import { World } from '../src/scene/World';

/** Every scene, with its areas put together, so that all of it can be looked at. */
export const scenes: Record<string, SceneFile> = Object.fromEntries(await Promise.all(sceneIds.map(async (id) => {
  const { areas = [], ...scene } = await loadScene(id);
  return [id, {
    ...scene,
    structures: [...scene.structures, ...areas.flatMap((a) => a.structures)],
    objects: [...scene.objects, ...areas.flatMap((a) => a.objects)],
  }];
})));

export function sceneWith(objects: ObjectDef[] = [], structures: StructureDef[] = []): SceneFile {
  return {
    version: 1,
    name: 'test',
    environment: { sky: 'clear', startHour: 9 },
    structures: [
      { id: 'ground', type: 'slab', area: [-20, -20, 20, 20], top: 0, material: 'grass' },
      ...structures,
    ],
    objects,
    zones: [],
    markers: [],
  };
}

export async function setup(scene: unknown = sceneWith()) {
  const physics = await Physics.create(TUNING.cat.gravity, TUNING.step);
  const world = new World(physics, createPrefabs(), createMaterials());
  world.load(scene);
  const cat = new CatController(physics);
  cat.teleport(0, 0.02, 0, 0);
  physics.step();
  const run = (seconds: number, intent: Partial<CatIntent> = {}, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / TUNING.step); i++) {
      world.beforeStep();
      cat.step(TUNING.step, { ...NO_INTENT, ...intent, jumpPressed: !!intent.jumpPressed && i === 0 });
      physics.step();
      each?.();
    }
  };
  run(0.3);
  return { physics, world, cat, run };
}

/** The real cat model, without its pictures, which need a browser. */
export async function loadCat() {
  const file = readFileSync('public/assets/cats/orange-tabby.glb');
  const noImages = (): GLTFLoaderPlugin => ({ name: 'no-images', loadTexture: async () => new THREE.Texture() });
  const loader = new GLTFLoader().register(noImages as Parameters<GLTFLoader['register']>[0]);
  return loader.parseAsync(new Uint8Array(file).buffer, '');
}
