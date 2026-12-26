import type { Prefab } from './schema';

export class PrefabRegistry {
  private prefabs = new Map<string, Prefab>();

  register(...prefabs: Prefab[]): this {
    for (const prefab of prefabs) {
      if (this.prefabs.has(prefab.id)) throw new Error(`Duplicate prefab "${prefab.id}"`);
      if (prefab.body === 'dynamic' && !(prefab.mass! > 0)) {
        throw new Error(`Dynamic prefab "${prefab.id}" needs a mass`);
      }
      this.prefabs.set(prefab.id, prefab);
    }
    return this;
  }

  has(id: string): boolean {
    return this.prefabs.has(id);
  }

  get(id: string): Prefab {
    const prefab = this.prefabs.get(id);
    if (!prefab) throw new Error(`Unknown prefab "${id}"`);
    return prefab;
  }

  /** Everything available, for the future builder's catalogue. */
  list(): Prefab[] {
    return [...this.prefabs.values()];
  }
}
