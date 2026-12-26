import type { ComponentDef, PartDef, Prefab, Vec3Tuple } from '../../scene/schema';
import { ANY, FLOOR, WALL, box, decor, rod, sign, soft, turned } from './parts';

const piece = (id: string, name: string, parts: PartDef[], components: ComponentDef[] = [], extra: Partial<Prefab> = {}): Prefab =>
  ({ id, name, category: 'bakery', body: 'fixed', placement: FLOOR, parts, components, ...extra });
const many = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));

/** A round loaf with a cross cut in it, or a long one with slashes. */
const loaf = (at: Vec3Tuple, size = 1, turn = 0): PartDef[] => [
  decor({ shape: 'sphere', size: [0.22 * size, 0.13 * size, 0.2 * size], at: [at[0], at[1] + 0.055 * size, at[2]], material: 'crust', turn: [0, turn, 0] }),
  ...[45, -45].map((by) => decor({ ...box([0.11 * size, 0.006, 0.012], [at[0], at[1] + 0.119 * size, at[2]], 'dough'), turn: [0, turn + by, 0] })),
];
const long = (at: Vec3Tuple, turn: Vec3Tuple = [0, 0, 0]): PartDef => decor({ shape: 'sphere', size: [0.075, 0.07, 0.5], at, material: 'crust', turn });

/** The old bakery and the yard in front of it. */
export const bakery: Prefab[] = [
  // Yard. The dog lies in front of the kennel, whose opening faces -Z.
  piece('kennel', 'Kennel', [
    box([0.05, 0.74, 1.1], [-0.475, 0.41, 0], 'wood.fence'), box([0.05, 0.74, 1.1], [0.475, 0.41, 0], 'wood.fence'), box([0.9, 0.74, 0.05], [0, 0.41, 0.525], 'wood.fence'),
    box([1, 0.05, 1.1], [0, 0.04, 0], 'wood.dark'),
    ...[-1, 1].map((s) => box([0.2, 0.74, 0.05], [s * 0.36, 0.41, -0.525], 'wood.fence')), decor(box([0.54, 0.16, 0.05], [0, 0.7, -0.525], 'wood.fence')),
    ...[0.53, -0.53].flatMap((z) => many(4, (i) => decor(box([0.9 - i * 0.22, 0.075, 0.04], [0, 0.815 + i * 0.073, z], 'wood.fence')))),
    ...[-1, 1].map((s) => ({ ...box([0.68, 0.04, 1.34], [s * 0.285, 0.96, 0], 'roof.slate'), turn: [0, 0, -s * 36] as Vec3Tuple })),
    decor(box([0.86, 0.03, 1], [0, 0.075, 0], 'fabric.towel')), sign(0.4, 0.13, [0, 0.7, -0.553], 'REX', '#f3e7c8', { turn: [0, 180, 0] }),
  ]),
  // Low enough to step over; the chain hangs from its ring.
  piece('chain.anchor', 'Ring in the ground', [
    decor(rod(0.34, 0.05, [0, 0.02, 0], 'iron')), decor(rod(0.12, 0.02, [0, 0.052, 0], 'iron')),
    ...many(8, (i) => decor(rod(0.014, 0.035, [Math.cos((i / 8) * Math.PI * 2) * 0.036, 0.09 + Math.sin((i / 8) * Math.PI * 2) * 0.036, 0], 'iron', [0, 0, (i / 8) * 360]))),
  ]),
  piece('sign.dog', 'Beware of the dog', [
    decor(box([0.62, 0.4, 0.02], [0, 0, 0.01], 'paint.mustard')), decor(box([0.58, 0.36, 0.006], [0, 0, 0.022], 'paint.white')),
    sign(0.54, 0.32, [0, 0, 0.027], 'BEWARE\nOF THE DOG', '#7a1712'),
  ], [], { placement: WALL }),
  piece('barrel', 'Wooden barrel', [
    { ...rod(0.6, 0.86, [0, 0.43, 0], 'wood.oak'), hidden: true },
    decor(turned([[0, 0], [0.25, 0], [0.285, 0.16], [0.3, 0.43], [0.285, 0.7], [0.25, 0.86], [0.235, 0.86], [0.235, 0.82], [0, 0.82]], [0, 0, 0], 'wood.oak')),
    ...[[0.09, 0.274], [0.24, 0.296], [0.62, 0.296], [0.77, 0.274]].map(([y, r]) => decor(rod(r! * 2 + 0.006, 0.04, [0, y!, 0], 'iron'))),
  ]),
  piece('trough', 'Water trough', [
    box([1.1, 0.05, 0.46], [0, 0.03, 0], 'stone'), ...[-1, 1].flatMap((s) => [box([1.1, 0.2, 0.06], [0, 0.12, s * 0.2], 'stone'), box([0.06, 0.2, 0.46], [s * 0.52, 0.12, 0], 'stone')]),
    decor(box([0.98, 0.02, 0.34], [0, 0.15, 0], 'water')),
  ], [{ type: 'drinkable', at: [0, 0.18, 0], size: [0.96, 0.4] }]),
  piece('sacks', 'Flour sacks', [
    { ...box([0.86, 0.36, 0.56], [0, 0.18, 0], 'fabric.linen'), hidden: true }, { ...box([0.5, 0.18, 0.4], [0, 0.45, 0], 'fabric.linen'), hidden: true },
    ...[[-0.22, 0.1, 0.02, 4], [0.22, 0.1, -0.03, -6], [-0.2, 0.28, -0.02, -8], [0.2, 0.28, 0.02, 5], [0, 0.46, 0, 88]].map(([x, y, z, a]) => decor({ ...soft([0.46, 0.19, 0.56], [x!, y!, z!], 'fabric.linen', 0.085), turn: [0, a!, 0] })),
    sign(0.24, 0.12, [-0.2, 0.28, 0.263], 'FLOUR', '#6b5a43', { turn: [0, -8, 0] }), sign(0.24, 0.12, [0.22, 0.1, 0.255], 'FLOUR', '#6b5a43', { turn: [0, -6, 0] }),
  ]),

  // Inside
  piece('oven.bread', 'Brick oven', [
    box([2.6, 0.95, 1.7], [0, 0.475, 0], 'brick'), box([2.6, 1.05, 1.5], [0, 1.6, -0.1], 'brick'), box([2.74, 0.1, 1.84], [0, 1, 0], 'stone'), box([2.7, 0.1, 1.62], [0, 2.17, -0.1], 'stone'),
    box([0.9, 0.8, 0.7], [0, 2.6, -0.45], 'brick'),
    decor(box([1.1, 0.62, 0.02], [0, 1.36, 0.656], 'plastic.black')), decor(box([0.98, 0.1, 0.02], [0, 1.12, 0.668], 'embers')), decor(box([1.0, 0.5, 0.006], [0, 1.34, 0.664], 'embers')),
    ...many(4, (i) => decor({ shape: 'sphere', size: [0.2, 0.13, 0.05], at: [-0.36 + i * 0.24, 1.2, 0.69], material: 'crust' })),
    ...many(9, (i) => {
      const a = (i / 8) * Math.PI;
      return decor({ ...box([0.15, 0.2, 0.06], [-Math.cos(a) * 0.62, 1.4 + Math.sin(a) * 0.36, 0.68], 'sandstone'), turn: [0, 0, 90 - (i / 8) * 180] });
    }),
    decor(box([0.7, 0.4, 0.02], [-0.6, 0.42, 0.856], 'iron')), decor(box([0.7, 0.4, 0.02], [0.6, 0.42, 0.856], 'iron')), ...[-0.6, 0.6].map((x) => decor(rod(0.02, 0.2, [x, 0.5, 0.885], 'gold', [0, 0, 90]))),
  ], [{ type: 'hazard', at: [0, 1.05, 0.78], size: [1.3, 0.28], damage: 16, line: 'Ouch! The oven is hot.' }, { type: 'lamp', at: [0, 1.4, 1.1], power: 5, range: 5 }]),
  piece('table.baker', "Baker's table", [
    box([2.2, 0.07, 0.9], [0, 0.835, 0], 'wood.oak'), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box([0.09, 0.8, 0.09], [x * 1.0, 0.4, z * 0.37], 'wood.oak'))), box([2, 0.04, 0.7], [0, 0.22, 0], 'wood.oak'),
    decor(box([0.9, 0.003, 0.5], [-0.35, 0.872, 0.06], 'paper')), ...many(6, (i) => decor({ shape: 'sphere', size: [0.13, 0.075, 0.12], at: [-0.65 + (i % 3) * 0.2, 0.9, -0.04 + Math.floor(i / 3) * 0.19], material: 'dough' })),
    decor(rod(0.055, 0.34, [-0.02, 0.9, 0.12], 'wood.dark', [90, 24, 0])),
    decor(turned([[0, 0], [0.09, 0], [0.16, 0.13], [0.15, 0.13], [0.08, 0.015], [0, 0.015]], [0.42, 0.87, -0.18], 'ceramic')), decor({ shape: 'sphere', size: [0.26, 0.1, 0.26], at: [0.42, 0.98, -0.18], material: 'dough' }),
    ...many(2, (i) => decor(soft([0.4, 0.17, 0.5], [-0.62 + i * 0.5, 0.33, 0], 'fabric.linen', 0.08))),
  ]),
  piece('rack.bread', 'Bread rack', [
    ...[-0.72, 0.72].flatMap((x) => [-0.19, 0.19].map((z) => box([0.05, 1.86, 0.05], [x, 0.93, z], 'wood.dark'))),
    ...[0.32, 0.8, 1.28, 1.76].map((y) => box([1.46, 0.035, 0.44], [0, y, 0], 'wood.oak')),
    ...[0.34, 0.82, 1.3].flatMap((y, row) => many(5, (i) => loaf([-0.56 + i * 0.28, y, 0.02], 1 + ((i + row) % 3) * 0.12, i * 40))).flat(),
  ]),
  piece('counter.bread', 'Bread counter', [
    box([2.6, 0.9, 0.56], [0, 0.45, 0], 'boards.white'), soft([2.72, 0.05, 0.68], [0, 0.925, 0.02], 'wood.oak', 0.012), decor(box([2.5, 0.08, 0.02], [0, 0.06, 0.29], 'plastic.black')),
    ...many(4, (i) => decor(soft([0.56, 0.68, 0.02], [-0.94 + i * 0.627, 0.5, 0.288], 'paint.white', 0.006))),
  ]),
  // Low, and open to a hungry cat. It fills the cat up better than any bowl.
  piece('basket.bread', 'Basket of bread', [
    turned([[0, 0], [0.2, 0], [0.25, 0.09], [0.265, 0.13], [0.245, 0.13], [0.23, 0.09], [0.19, 0.02], [0, 0.02]], [0, 0, 0], 'rope'),
    ...[[0, 0.055, 0, 0], [-0.1, 0.07, 0.07, 30], [0.1, 0.07, 0.05, 70], [0.02, 0.07, -0.11, 110]].flatMap(([x, y, z, a]) => loaf([x!, y!, z!], 0.78, a)),
  ], [{ type: 'container', start: 100, uses: 40 }, { type: 'edible', at: [0, 0.1, 0], size: [0.26, 0.26], food: 60 }]),
  piece('stand.baguettes', 'Baguettes in a basket', [
    { ...rod(0.38, 0.5, [0, 0.25, 0], 'rope'), hidden: true }, decor(turned([[0, 0], [0.15, 0], [0.19, 0.46], [0.2, 0.5], [0.18, 0.5], [0.14, 0.03], [0, 0.03]], [0, 0, 0], 'rope')),
    ...many(8, (i) => long([Math.cos(i * 0.785) * 0.09, 0.5, Math.sin(i * 0.785) * 0.09], [90 + Math.sin(i * 0.785) * 9, 0, -Math.cos(i * 0.785) * 9])),
  ]),
  piece('bucket.water', 'Bucket of water', [
    turned([[0, 0], [0.1, 0], [0.125, 0.13], [0.13, 0.135], [0.12, 0.135], [0.095, 0.01], [0, 0.01]], [0, 0, 0], 'steel'),
    decor({ ...rod(0.225, 0.03, [0, 0.095, 0], 'water.clear'), fill: true }),
  ], [{ type: 'container', start: 100, uses: 30 }, { type: 'drinkable', at: [0, 0.12, 0], size: [0.05, 0.05] }]),
  piece('tray.buns', 'Tray of rolls', [
    soft([0.6, 0.02, 0.4], [0, 0.01, 0], 'iron', 0.008), ...many(12, (i) => decor({ shape: 'sphere', size: [0.095, 0.06, 0.085], at: [-0.21 + (i % 4) * 0.14, 0.045, -0.12 + Math.floor(i / 4) * 0.12], material: 'crust' })),
  ], [{ type: 'container', start: 100, uses: 30 }, { type: 'edible', at: [0, 0.03, 0], size: [0.56, 0.36], food: 60 }], { placement: ANY }),
  piece('peel', "Baker's peel", [
    decor(rod(0.032, 1.5, [0, 0.85, 0], 'wood.oak')), decor(soft([0.3, 0.4, 0.016], [0, 1.72, 0], 'wood.oak', 0.007)),
  ], [], { placement: WALL }),
  piece('sign.prices', 'Bread prices', [
    decor(box([1.3, 0.8, 0.03], [0, 0, 0.015], 'paint.black')), ...[-1, 1].map((s) => decor(box([1.36, 0.05, 0.05], [0, s * 0.41, 0.025], 'wood.oak'))), ...[-1, 1].map((s) => decor(box([0.05, 0.86, 0.05], [s * 0.665, 0, 0.025], 'wood.oak'))),
    sign(1.16, 0.68, [0, 0, 0.034], 'Farmhouse loaf   3.80\nBaguette   1.60\nRolls   0.50\nThe dog has eaten already', '#f1ece0', { font: '"Chalkboard SE", "Segoe Print", "Comic Sans MS", cursive' }),
  ], [], { placement: WALL }),
];
