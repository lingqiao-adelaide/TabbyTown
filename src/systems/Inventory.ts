import { LIFE } from '../config/life';

export interface Item {
  /** Unique, and the same as the object's id while it lies in the world. */
  id: string;
  prefab: string;
}
export interface InventorySave {
  mouth: Item | null;
  pouch: (Item | null)[];
  den: Item[];
  worn: Item | null;
}

/** One thing in the mouth, small things in the collar pouch, the rest in the den. */
export class Inventory {
  mouth: Item | null = null;
  pouch: (Item | null)[] = Array(LIFE.pouchSlots).fill(null);
  den: Item[] = [];
  worn: Item | null = null;

  constructor(
    private readonly fitsPouch: (prefab: string) => boolean,
    private readonly onChange: () => void = () => {},
  ) {}

  /** Takes something into the mouth. False if the mouth is full. */
  hold(item: Item): boolean {
    if (this.mouth) return false;
    this.mouth = item;
    this.onChange();
    return true;
  }

  release(): Item | null {
    const item = this.mouth;
    this.mouth = null;
    if (item) this.onChange();
    return item;
  }

  /** Mouth to the first free pouch slot. */
  stash(): 'ok' | 'empty' | 'too-big' | 'full' {
    if (!this.mouth) return 'empty';
    if (!this.fitsPouch(this.mouth.prefab)) return 'too-big';
    const slot = this.pouch.indexOf(null);
    if (slot < 0) return 'full';
    this.pouch[slot] = this.release();
    this.onChange();
    return 'ok';
  }

  /** Pouch slot to mouth, swapping if both are full. False if that is not possible. */
  take(slot: number): boolean {
    const item = this.pouch[slot];
    if (!item || (this.mouth && !this.fitsPouch(this.mouth.prefab))) return false;
    this.pouch[slot] = this.mouth;
    this.mouth = item;
    this.onChange();
    return true;
  }

  storeInDen(): boolean {
    if (!this.mouth) return false;
    this.den.push(this.mouth);
    this.mouth = null;
    this.onChange();
    return true;
  }

  takeFromDen(index: number): boolean {
    if (this.mouth || !this.den[index]) return false;
    this.mouth = this.den.splice(index, 1)[0]!;
    this.onChange();
    return true;
  }

  /** Puts on the collar in the mouth. The old one goes back to the mouth. */
  wear(): void {
    [this.worn, this.mouth] = [this.mouth, this.worn];
    this.onChange();
  }

  takeOff(): boolean {
    if (!this.worn || this.mouth) return false;
    this.wear();
    return true;
  }

  all(): Item[] {
    return [this.mouth, this.worn, ...this.pouch, ...this.den].filter((i): i is Item => i !== null);
  }

  save(): InventorySave {
    return { mouth: this.mouth, pouch: [...this.pouch], den: [...this.den], worn: this.worn };
  }

  load(data: InventorySave, known: (prefab: string) => boolean): void {
    const ok = (item: Item | null | undefined) => (item && known(item.prefab) ? { id: item.id, prefab: item.prefab } : null);
    this.mouth = ok(data.mouth);
    this.worn = ok(data.worn);
    this.pouch = Array.from({ length: LIFE.pouchSlots }, (_, i) => ok(data.pouch?.[i]));
    this.den = (data.den ?? []).map(ok).filter((i): i is Item => i !== null);
    this.onChange();
  }
}
