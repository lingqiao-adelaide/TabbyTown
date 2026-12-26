import type { Area, AreaDef, ObjectDef, StructureDef } from './schema';

/** How much of an area is there. Each level includes the ones before it. */
export const Level = { none: 0, seen: 1, detailed: 2, solid: 3 } as const;

/**
 * Metres from the cat to the edge of an area at which each level begins. Anything that is
 * hidden beyond `detailed` anyway (see World.hideFar) is not made before that.
 */
export const REACH = { solid: 20, detailed: 45, seen: 170 };
/** An area goes back a level only this much further out, so that pacing about at the edge changes nothing. */
const SLACK = 12;
/** An area this near must be solid before the cat may move on. */
const TOUCH = 6;

type Def = { structure: StructureDef } | { object: ObjectDef };

/** What the world does for its areas. */
export interface Site {
  has(id: string): boolean;
  build(def: Def): void;
  take(id: string): void;
  solid(id: string): boolean;
  setSolid(id: string, on: boolean): void;
  /** Whether something is big enough to be seen from far away. */
  landmark(def: Def): boolean;
  /** Whether everything an area is made of has been fetched; asks for it if not. */
  fetched(prefabs: readonly string[]): boolean;
}

export class AreaState {
  readonly id: string;
  /** The rectangle around everything in it. */
  readonly bounds: Area;
  level: number = Level.none;
  /** The level the work below leads to. */
  private goal: number = Level.none;
  private work: (() => void)[] = [];
  private readonly defs: { id: string; def: Def; landmark?: boolean }[];
  private readonly prefabs: string[];

  constructor(area: AreaDef, objects: ObjectDef[], private readonly site: Site) {
    this.id = area.id;
    this.defs = [
      ...area.structures.map((structure) => ({ id: structure.id, def: { structure } })),
      ...objects.map((object) => ({ id: object.id, def: { object } })),
    ];
    this.prefabs = [...new Set(objects.map((o) => o.prefab))];
    this.bounds = boundsOf(area);
  }

  distance(x: number, z: number): number {
    const [x0, z0, x1, z1] = this.bounds;
    return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  }

  /** The level that suits a distance, given the level it has. */
  wanted(distance: number): number {
    const within = (level: number, reach: number) => distance <= reach + (this.goal >= level ? SLACK : 0);
    if (within(Level.solid, REACH.solid)) return Level.solid;
    if (within(Level.detailed, REACH.detailed)) return Level.detailed;
    return within(Level.seen, REACH.seen) ? Level.seen : Level.none;
  }

  /** Works toward a level until `until` says stop. Returns whether it is there. */
  advance(goal: number, until: () => boolean): boolean {
    if (this.level === goal && this.goal === goal) return true;
    if (goal > this.goal && !this.site.fetched(this.prefabs)) return false;
    if (goal !== this.goal || !this.work.length) this.plan(goal);
    if (goal < this.level) this.level = goal; // no longer to be relied on
    while (this.work.length) {
      this.work.pop()!();
      if (this.work.length && until()) return false;
    }
    this.level = goal;
    return true;
  }

  /** Lists what differs between how things are and how they should be. */
  private plan(goal: number): void {
    const { site } = this;
    this.goal = goal;
    const work: (() => void)[] = [];
    for (const item of this.defs) {
      const { id, def } = item;
      const there = site.has(id);
      const wanted = goal >= Level.detailed || (goal === Level.seen && (item.landmark ??= site.landmark(def)));
      if (there && !wanted) work.push(() => site.take(id));
      if (!there && wanted) work.push(() => site.build(def));
      if (wanted && (there && site.solid(id)) !== (goal === Level.solid)) work.push(() => site.setSolid(id, goal === Level.solid));
    }
    this.work = work.reverse();
  }
}

/** The rectangle around everything placed in an area, with a little room to spare. */
export function boundsOf({ structures, objects }: Pick<AreaDef, 'structures' | 'objects'>): Area {
  const xs: number[] = [];
  const zs: number[] = [];
  for (const s of structures) {
    const [x0, z0, x1, z1] = 'area' in s ? s.area : [...s.from, ...s.to];
    xs.push(x0!, x1!);
    zs.push(z0!, z1!);
  }
  for (const { position: [x, , z] } of objects) {
    xs.push(x);
    zs.push(z);
  }
  if (!xs.length) return [0, 0, 0, 0];
  return [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1];
}

/** The areas of a world, which come and go with the cat. */
export class Areas {
  constructor(readonly list: AreaState[]) {}

  /** Whether everything at a point can be stood on. */
  solidAt(x: number, z: number): boolean {
    return this.list.every((a) => a.level === Level.solid || a.distance(x, z) > 0);
  }

  /** Makes everything the cat could touch solid. False while some of it is still being fetched. */
  attend(x: number, z: number): boolean {
    let ready = true;
    for (const area of this.list) {
      if (area.level !== Level.solid && area.distance(x, z) < TOUCH) ready = area.advance(Level.solid, () => false) && ready;
    }
    return ready;
  }

  /** Works on what is nearest, for at most so many milliseconds. Returns whether everything is as it should be. */
  tend(x: number, z: number, milliseconds: number): boolean {
    const end = performance.now() + milliseconds;
    const late = () => performance.now() >= end;
    let done = true;
    for (const { area, far } of this.list.map((area) => ({ area, far: area.distance(x, z) })).sort((a, b) => a.far - b.far)) {
      done = area.advance(area.wanted(far), late) && done;
      if (late()) return false;
    }
    return done;
  }
}
