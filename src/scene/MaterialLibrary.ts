import type * as THREE from 'three';

/** Shared named materials. Objects refer to them by id and never dispose them. */
export class MaterialLibrary {
  constructor(private readonly materials: Record<string, THREE.Material>) {}

  has(id: string): boolean {
    return Object.hasOwn(this.materials, id);
  }

  get(id: string): THREE.Material {
    if (!this.has(id)) throw new Error(`Unknown material "${id}"`);
    return this.materials[id]!;
  }
}
