import type { SpotDef, WaysDef } from '../scene/schema';

export interface Point { x: number; z: number }

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** The point on a line between two others that is nearest to a third. */
export function onto(p: Point, a: Point, b: Point): Point & { share: number } {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const long = dx * dx + dz * dz;
  const share = long ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / long)) : 0;
  return { x: a.x + dx * share, z: a.z + dz * share, share };
}

/** The paths people walk on: named points joined by straight lines that are free of obstacles. */
export class Ways {
  private readonly points = new Map<string, Point>();
  private readonly links = new Map<string, string[]>();

  constructor(ways: WaysDef = { points: {}, links: [] }, spots: SpotDef[] = []) {
    for (const [id, [x, z]] of Object.entries(ways.points)) this.points.set(id, { x, z });
    ways.links.forEach(([a, b]) => this.join(a, b));
    // The place in front of a seat is a point of its own.
    for (const { id, from, enter } of spots) {
      if (!from || !enter) continue;
      this.points.set(`@${id}`, { x: enter[0], z: enter[1] });
      this.join(`@${id}`, from);
    }
  }

  at(id: string): Point | undefined {
    return this.points.get(id);
  }

  /** Every line once, for checking them. */
  lines(): [string, string][] {
    return [...this.links].flatMap(([a, list]) => list.filter((b) => a < b).map((b): [string, string] => [a, b]));
  }

  /** Like `route`, to a point that has no name at hand. */
  routeTo(from: Point, to: Point): Point[] {
    for (const [id, p] of this.points) if (p === to) return this.route(from, id);
    return [];
  }

  /** The points to walk through, from anywhere near a path to a named point. Empty if there is no way. */
  route(from: Point, to: string): Point[] {
    if (!this.points.has(to)) return [];
    // Get onto the nearest line first.
    let best = Infinity;
    let start: { at: Point; ends: [string, string] } | null = null;
    for (const [a, b] of this.lines()) {
      const at = onto(from, this.points.get(a)!, this.points.get(b)!);
      const away = far(from, at);
      if (away < best) [best, start] = [away, { at, ends: [a, b] }];
    }
    if (!start) return [];
    const cost = new Map<string, number>(start.ends.map((id) => [id, far(start!.at, this.points.get(id)!)]));
    const before = new Map<string, string>();
    const open = new Set<string>(start.ends);
    while (open.size) {
      let now = '';
      for (const id of open) if (!now || cost.get(id)! < cost.get(now)!) now = id;
      open.delete(now);
      if (now === to) break;
      for (const next of this.links.get(now) ?? []) {
        const c = cost.get(now)! + far(this.points.get(now)!, this.points.get(next)!);
        if (c >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, c);
        before.set(next, now);
        open.add(next);
      }
    }
    if (!cost.has(to)) return [];
    const path: Point[] = [];
    for (let id: string | undefined = to; id; id = before.get(id)) path.unshift(this.points.get(id)!);
    return best > 0.05 || far(start.at, path[0]!) > 0.05 ? [start.at, ...path] : path;
  }

  private join(a: string, b: string): void {
    for (const id of [a, b]) if (!this.points.has(id)) throw new Error(`No point on the paths is called "${id}"`);
    this.links.set(a, [...(this.links.get(a) ?? []), b]);
    this.links.set(b, [...(this.links.get(b) ?? []), a]);
  }
}
