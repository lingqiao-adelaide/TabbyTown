import type { LifeSave, WorldSave } from './CatLife';

const VERSION = 1;

export interface SaveFile {
  version: number;
  cat: { at: [number, number, number]; heading: number };
  life: LifeSave;
  /** The scene the cat is in, which `life` describes. Older saves are all from the first scene. */
  scene?: string;
  /** How the cat left the other scenes. */
  elsewhere?: Record<string, WorldSave>;
  /** How fond each person is of the cat. */
  people?: Record<string, number>;
  /** Hours since midnight before the first day. */
  time?: number;
}

/** The part of localStorage that saving needs. */
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** One save for the whole game. A damaged or outdated save is ignored rather than crashing the game. */
export class Save {
  private readonly key: string;

  constructor(private readonly store: Store, name: string) {
    this.key = `house-cat.save.${name}`;
  }

  read(): SaveFile | null {
    try {
      const data = JSON.parse(this.store.getItem(this.key) ?? 'null') as SaveFile | null;
      return data?.version === VERSION && Array.isArray(data.cat?.at) && data.life ? data : null;
    } catch {
      return null;
    }
  }

  write(data: Omit<SaveFile, 'version'>): boolean {
    try {
      this.store.setItem(this.key, JSON.stringify({ version: VERSION, ...data }));
      return true;
    } catch {
      return false; // storage full or blocked: play on without saving
    }
  }

  clear(): void {
    this.store.removeItem(this.key);
  }
}
