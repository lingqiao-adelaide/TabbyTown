import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { download } from './download';

/** Where the world gets loaded models from. Tests run without one. */
export interface ModelSource {
  /** A fresh copy that shares geometry and materials, or null if not loaded. */
  model(id: string): THREE.Object3D | null;
  loadModels(ids: Iterable<string>): Promise<void>;
}

/** Loads and caches files from public/assets. */
export class Assets implements ModelSource {
  private readonly gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly models = new Map<string, THREE.Object3D>();
  private readonly clips = new Map<string, Promise<THREE.AnimationClip[]>>();
  private readonly pending = new Set<Promise<unknown>>();

  private asked = 0;
  private arrived = 0;

  constructor(private readonly base: string, private readonly onProgress: (share: number) => void) {}

  private async file(path: string): Promise<ArrayBuffer> {
    this.asked++;
    try {
      return await download(`${this.base}${path}?v=${__ASSETS__}`);
    } finally {
      this.onProgress(++this.arrived / this.asked);
    }
  }

  texture = (name: string): THREE.Texture => {
    const texture = new THREE.Texture();
    this.pending.add((async () => {
      try {
        const image = new Image();
        image.src = URL.createObjectURL(new Blob([await this.file(`textures/${name}.webp`)], { type: 'image/webp' }));
        await image.decode();
        URL.revokeObjectURL(image.src);
        texture.image = image;
        texture.needsUpdate = true;
      } catch (error) {
        console.warn(`Texture "${name}" is missing`, error);
      }
    })());
    return texture;
  };

  async loadModels(ids: Iterable<string>): Promise<void> {
    await Promise.all([...new Set(ids)].filter((id) => !this.models.has(id)).map(async (id) => {
      try {
        const { scene } = await this.gltf.parseAsync(await this.file(`models/${id}.glb`), '');
        this.models.set(id, scene);
      } catch (error) {
        console.warn(`Model "${id}" could not be loaded; simple shapes are used instead.`, error);
      }
    }));
  }

  /** A model with its animations, for characters. Null if it cannot be loaded. */
  async character(file: string): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] } | null> {
    try {
      return await this.gltf.parseAsync(await this.file(file), '');
    } catch (error) {
      console.warn(`Character "${file}" could not be loaded`, error);
      return null;
    }
  }

  /** Movement clips only, loaded once per file. */
  movements(file: string): Promise<THREE.AnimationClip[]> {
    let clips = this.clips.get(file);
    if (!clips) this.clips.set(file, (clips = this.character(file).then((c) => c?.animations ?? [])));
    return clips;
  }

  async sky(id: string): Promise<THREE.DataTexture | null> {
    try {
      const texture = new HDRLoader().createDataTexture(await this.file(`sky/${id}.hdr`));
      Object.assign(texture, {
        colorSpace: THREE.LinearSRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        generateMipmaps: false, flipY: true, needsUpdate: true,
      });
      // The sun disc is thousands of times brighter than the sky. The sun light
      // already covers it, so cap it here (0x4c00 is 16.0 as a half float).
      const data = texture.image.data as unknown as Uint16Array;
      for (let i = 0; i < data.length; i++) if (data[i]! > 0x4c00) data[i] = 0x4c00;
      texture.mapping = THREE.EquirectangularReflectionMapping;
      return texture;
    } catch (error) {
      console.warn('Sky could not be loaded', error);
      return null;
    }
  }

  texturesReady(): Promise<unknown> {
    return Promise.all(this.pending);
  }

  model(id: string): THREE.Object3D | null {
    return this.models.get(id)?.clone(true) ?? null;
  }
}
