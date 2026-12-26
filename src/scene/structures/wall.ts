import type { WallDef } from '../schema';

export const WALL_THICKNESS = 0.12;
const FRAME_WIDTH = 0.06;

/** A solid rectangle of wall: u runs along the wall, y is up from its base. */
export interface WallPiece {
  u0: number;
  u1: number;
  y0: number;
  y1: number;
  /** Frames are trim around windows and doors; they do not block movement. */
  kind: 'solid' | 'glass' | 'frame';
}

export const wallLength = (w: Pick<WallDef, 'from' | 'to'>): number =>
  Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]);

/** Cuts a wall into solid pieces around its openings. Ends extend to close corners. */
export function wallPieces(wall: WallDef): WallPiece[] {
  const half = (wall.thickness ?? WALL_THICKNESS) / 2;
  const pieces: WallPiece[] = [];
  let u = -half;
  const add = (u0: number, u1: number, y0: number, y1: number, kind: WallPiece['kind'] = 'solid') => {
    if (u1 - u0 > 1e-4 && y1 - y0 > 1e-4) pieces.push({ u0, u1, y0, y1, kind });
  };
  for (const o of [...(wall.openings ?? [])].sort((a, b) => a.at - b.at)) {
    const left = o.at - o.width / 2;
    const right = o.at + o.width / 2;
    const sill = o.sill ?? 0;
    add(u, left, 0, wall.height);
    add(left, right, 0, sill);
    add(left, right, sill + o.height, wall.height);
    const f = FRAME_WIDTH;
    const top = sill + o.height;
    if (o.type === 'window') {
      const middle = (left + right) / 2;
      add(left, right, sill, top, 'glass');
      add(left, right, sill, sill + f, 'frame');
      add(middle - f / 3, middle + f / 3, sill + f, top - f, 'frame');
    }
    if (o.type !== 'catflap') {
      const outer = o.type === 'window' ? 0 : f;
      const lip = o.type === 'window' ? 0 : 0.01; // covers the cut edge of the wall
      add(left - outer, left - outer + f + lip, sill, top - lip, 'frame');
      add(right + outer - f - lip, right + outer, sill, top - lip, 'frame');
      add(left - outer, right + outer, top - f + outer - lip, top + outer, 'frame');
    }
    u = right;
  }
  add(u, wallLength(wall) + half, 0, wall.height);
  return pieces;
}
