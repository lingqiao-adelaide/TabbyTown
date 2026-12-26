import type { PartDef, Prefab, Vec3Tuple } from '../../scene/schema';
import { FLOOR, box, decor, rod, sign } from './parts';

type Face = 'front' | 'back' | 'left' | 'right';

interface Building {
  id: string;
  name: string;
  /** Width along X, depth along Z. The front faces -Z. */
  size: [width: number, depth: number];
  floors: number;
  wall: string;
  trim?: string;
  door?: string;
  /** Turns the ground floor into a shop front. */
  shop?: { text: string; board: string; ink?: string; awning?: string };
  /** Only an upper storey, to stand on top of walls built separately. */
  upper?: boolean;
  /** A different, usually pale, ground floor. */
  base?: string;
}

const STOREY = 2.8;
const SHOP = 3.4;

/** Height of the walls, which is where a roof should start. */
export const wallTop = ({ floors, shop, upper }: Pick<Building, 'floors' | 'shop' | 'upper'>): number =>
  floors * STOREY + (shop ? SHOP - STOREY : 0) + (upper ? 0 : 0.2);

/** A house or shop with real sash windows, sills, gutters and a door, all from measurements. */
export function building(def: Building): Prefab {
  const { size: [w, d], floors, wall, trim = 'paint.white', door = 'paint.green', shop, upper, base } = def;
  const top = wallTop(def);
  const parts: PartDef[] = [box([w, top, d], [0, top / 2, 0], wall)];

  /** Places a flat piece on one side: `u` along it, `y` up, `out` away from the wall. */
  const on = (face: Face, u: number, y: number, out: number, su: number, sh: number, so: number, material: string) => {
    const side = face === 'left' || face === 'right';
    const sign_ = face === 'front' || face === 'left' ? -1 : 1;
    const at: Vec3Tuple = side ? [sign_ * (w / 2 + out), y, u] : [u, y, sign_ * (d / 2 + out)];
    parts.push(decor(box(side ? [so, sh, su] : [su, sh, so], at, material)));
  };

  /** Behind some windows a lamp is lit in the evening, behind a few until late. */
  let count = def.id.length;
  const window = (face: Face, u: number, y: number, ww: number, h: number, blind: number) => {
    count = (count * 37 + 11) % 101;
    on(face, u, y, 0.012, ww, h, 0.02, count < 40 ? 'glass.evening' : count < 58 ? 'glass.late' : 'glass.dark');
    if (blind) on(face, u, y + h / 2 - (h * blind) / 2, 0.024, ww, h * blind, 0.006, 'fabric.white');
    const f = 0.06;
    for (const s of [-1, 1]) on(face, u + s * (ww / 2), y, 0.04, f, h + f, 0.09, trim);
    on(face, u, y + h / 2, 0.04, ww + f, f, 0.09, trim);
    on(face, u, y - h / 2, 0.04, ww + f, f, 0.09, trim);
    on(face, u, y, 0.036, ww, 0.045, 0.05, trim);
    on(face, u, y, 0.034, 0.03, h, 0.04, trim);
    on(face, u, y - h / 2 - 0.07, 0.07, ww + 0.24, 0.08, 0.16, 'stone');
    on(face, u, y + h / 2 + 0.13, 0.015, ww + 0.26, 0.18, 0.04, 'stone');
  };

  const columns = Math.max(2, Math.round(w / 2.7));
  const step = w / columns;
  const doorColumn = Math.floor((columns - 1) / 2);
  let floorBase = upper ? 0 : 0.2;
  for (let f = 0; f < floors; f++) {
    const ground = f === 0 && !upper;
    const storey = ground && shop ? SHOP : STOREY;
    const y = floorBase + 1.5;
    if (ground && base) for (const face of ['front', 'back', 'left', 'right'] as const) on(face, 0, floorBase + storey / 2, 0.005, (face === 'left' || face === 'right' ? d : w) + 0.02, storey, 0.012, base);
    for (let c = 0; c < columns; c++) {
      const u = -w / 2 + step * (c + 0.5);
      const blind = [0, 0.34, 0, 0.5, 0.2][(c * 3 + f * 2 + def.id.length) % 5]!;
      window('back', u, y, 1.05, 1.35, blind);
      if (!ground || (!shop && c !== doorColumn)) window('front', u, y, 1.05, 1.45, blind);
    }
    for (const face of ['left', 'right'] as const) window(face, d * 0.18, y, 0.8, 1.25, 0.2);
    floorBase += storey;
  }

  if (!upper) {
    for (const face of ['front', 'back', 'left', 'right'] as const) on(face, 0, 0.15, 0.03, (face === 'left' || face === 'right' ? d : w) + 0.08, 0.3, 0.06, 'stone');
  }
  // Moulding under the eaves, gutter and drainpipe.
  for (const face of ['front', 'back'] as const) {
    on(face, 0, top - 0.09, 0.05, w + 0.1, 0.16, 0.1, trim);
    parts.push(decor(rod(0.11, w + 0.5, [0, top - 0.02, (face === 'front' ? -1 : 1) * (d / 2 + 0.36)], 'paint.black', [0, 0, 90])));
  }
  parts.push(decor(rod(0.08, top - 0.1, [w / 2 - 0.14, top / 2, -d / 2 - 0.08], 'paint.black')));

  if (!upper && !shop) {
    const u = -w / 2 + step * (doorColumn + 0.5);
    on('front', u, 1.25, 0.02, 0.94, 2.1, 0.05, door);
    for (const [dx, y, h] of [[-0.2, 0.75, 0.7], [0.2, 0.75, 0.7], [-0.2, 1.55, 0.6], [0.2, 1.55, 0.6]] as const) on('front', u + dx, y, 0.05, 0.3, h, 0.02, door);
    on('front', u, 2.12, 0.05, 0.78, 0.2, 0.02, 'glass.dark');
    parts.push(decor({ shape: 'sphere', size: [0.06, 0.06, 0.06], at: [u + 0.38, 1.2, -d / 2 - 0.08], material: 'gold' }));
    for (const s of [-1, 1]) on('front', u + s * 0.54, 1.3, 0.05, 0.14, 2.2, 0.1, trim);
    on('front', u, 2.46, 0.1, 1.4, 0.14, 0.24, trim);
    parts.push(box([1.5, 0.2, 0.7], [u, 0.1, -d / 2 - 0.35], 'stone'));
  }

  if (shop) {
    const { board, text, ink = '#f3e7c8', awning } = shop;
    const inner = w - 0.5;
    const bays = Math.max(2, Math.round(inner / 2.3));
    const bay = inner / bays;
    const doorBay = Math.floor(bays / 2);
    for (let i = 0; i <= bays; i++) on('front', -inner / 2 + bay * i, 1.45, 0.09, 0.16, 2.9, 0.18, board);
    for (let i = 0; i < bays; i++) {
      const u = -inner / 2 + bay * (i + 0.5);
      const isDoor = i === doorBay;
      on('front', u, 1.45, 0.02, bay, 2.9, 0.04, board);
      if (isDoor) {
        on('front', u, 1.32, 0.05, 0.8, 1.5, 0.02, 'glass.dark');
        on('front', u, 2.55, 0.05, bay - 0.24, 0.4, 0.02, 'glass.dark');
        on('front', u + 0.34, 1.15, 0.1, 0.03, 0.32, 0.05, 'gold');
      } else {
        on('front', u, 1.65, 0.05, bay - 0.24, 1.9, 0.02, 'glass.evening');
        on('front', u, 2.15, 0.07, bay - 0.24, 0.04, 0.05, board);
        on('front', u, 0.62, 0.08, bay - 0.1, 0.07, 0.14, board);
      }
    }
    on('front', 0, 3.12, 0.12, w - 0.2, 0.52, 0.24, board);
    on('front', 0, 3.42, 0.17, w - 0.05, 0.08, 0.34, trim);
    parts.push(sign(w * 0.8, 0.4, [0, 3.12, -d / 2 - 0.245], text, ink, { turn: [0, 180, 0] }));
    if (awning) {
      parts.push(decor({ ...box([w - 0.6, 0.02, 1.25], [0, 2.62, -d / 2 - 0.78], awning), turn: [-24, 0, 0] }));
      parts.push(decor(box([w - 0.6, 0.18, 0.015], [0, 2.28, -d / 2 - 1.35], awning)));
    }
  }
  return { id: def.id, name: def.name, category: 'buildings', body: 'fixed', building: true, placement: FLOOR, parts };
}

export const BUILDINGS: Building[] = [
  { id: 'house.cream', name: 'Cream house', size: [8, 7], floors: 2, wall: 'plaster.cream', door: 'paint.navy' },
  { id: 'house.rose', name: 'Rose house', size: [8, 7], floors: 2, wall: 'plaster.rose', door: 'paint.teal' },
  { id: 'house.blue', name: 'Pale blue house', size: [8, 7], floors: 2, wall: 'plaster.blue', door: 'paint.wine' },
  { id: 'house.red', name: 'Red brick house', size: [9, 7], floors: 2, wall: 'brick.red', door: 'paint.black' },
  { id: 'house.brown', name: 'Brown brick house', size: [9, 7], floors: 2, wall: 'brick.brown', door: 'paint.mustard' },
  { id: 'house.pale', name: 'Pale brick house', size: [9, 7], floors: 2, wall: 'brick.pale', door: 'paint.green' },
  { id: 'cottage', name: 'Stone cottage', size: [8, 6], floors: 1, wall: 'sandstone', door: 'paint.teal' },
  { id: 'flats', name: 'Block of flats', size: [15, 9], floors: 4, wall: 'brick.brown', base: 'plaster.cream', shop: { text: 'GREENGROCER', board: 'boards.green', awning: 'awning.green' } },
  { id: 'shop.bakery', name: 'Bakery', size: [8, 8], floors: 2, wall: 'brick.pale', shop: { text: "Rosa's Bakery", board: 'boards.teal', awning: 'awning.red' } },
  { id: 'shop.books', name: 'Bookshop', size: [8, 8], floors: 3, wall: 'brick.red', shop: { text: 'The Dusty Page · Books', board: 'boards.navy' } },
  { id: 'shop.flowers', name: 'Flower shop', size: [8, 8], floors: 2, wall: 'plaster.ochre', shop: { text: 'Petal & Stem', board: 'boards.green', awning: 'awning.blue' } },
  { id: 'shop.clinic', name: 'Pet clinic', size: [8, 7], floors: 2, wall: 'plaster.rose', shop: { text: 'Paws & Whiskers · Pet Clinic', board: 'boards.white', ink: '#22573c' } },
  { id: 'shop.oven', name: 'Old bakery', size: [8.4, 7], floors: 2, wall: 'brick.red', shop: { text: 'The Old Oven · Bread since 1902', board: 'boards.white', ink: '#5a3216', awning: 'awning.red' } },
  { id: 'library', name: 'Library', size: [15, 9], floors: 2, wall: 'sandstone', door: 'paint.wine' },
  { id: 'cafe.upstairs', name: 'Flat above the cafe', size: [9.24, 9.74], floors: 1, wall: 'brick.red', upper: true },
];

export const buildings: Prefab[] = [
  ...BUILDINGS.map(building),
  {
    id: 'chimney', name: 'Chimney', category: 'buildings', body: 'fixed', building: true, placement: FLOOR,
    parts: [box([0.9, 1.8, 0.6], [0, 0.9, 0], 'brick'), box([1, 0.12, 0.7], [0, 1.8, 0], 'stone'),
      ...[-0.22, 0.22].map((x) => rod(0.22, 0.4, [x, 2.05, 0], 'planter.clay'))],
  },
  {
    id: 'shed', name: 'Garden shed', category: 'buildings', body: 'fixed', building: true, placement: FLOOR,
    parts: [
      box([2.2, 1.95, 1.7], [0, 0.975, 0], 'boards.green'), decor(box([0.85, 1.75, 0.04], [-0.35, 0.9, -0.86], 'wood.fence')),
      decor(box([0.6, 0.5, 0.03], [0.6, 1.3, -0.86], 'glass.dark')),
      { ...box([2.5, 0.06, 1.15], [0, 2.14, -0.48], 'roof.slate'), turn: [-22, 0, 0] },
      { ...box([2.5, 0.06, 1.15], [0, 2.14, 0.48], 'roof.slate'), turn: [22, 0, 0] },
    ],
  },
];
