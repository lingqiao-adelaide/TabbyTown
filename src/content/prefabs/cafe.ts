import type { ModelDef, PartDef, Prefab } from '../../scene/schema';
import { ANY, FLOOR, WALL, ball, box, decor, rod, sign, soft, turned } from './parts';

const piece = (id: string, name: string, parts: PartDef[], extra: Partial<Prefab> = {}): Prefab =>
  ({ id, name, category: 'cafe', body: 'fixed', placement: FLOOR, parts, ...extra });
const model = (file: string, extra: Partial<ModelDef> = {}): { model: ModelDef } => ({ model: { file, ...extra } });
const many = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));
const CHALK = { font: '"Chalkboard SE", "Segoe Print", "Comic Sans MS", cursive' };

const BOOKS = ['paint.wine', 'paint.navy', 'paint.green', 'paint.mustard', 'fabric.linen', 'paint.teal', 'cardboard'];
/** A row of books of uneven sizes standing on a shelf. */
/** Where the side of a bookcase begins. */
const SHELF_END = 0.58;
const books = (count: number, x0: number, y: number, z: number, seed: number): PartDef[] => {
  let x = x0;
  const row: PartDef[] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.abs(Math.sin((i + 1) * 12.9 + seed * 7.3));
    const [thick, tall] = [0.022 + r * 0.026, 0.19 + ((r * 7) % 1) * 0.07];
    if ((x += thick) > SHELF_END) break;
    row.push(decor(box([thick - 0.002, tall, 0.15], [x - thick / 2, y + tall / 2, z], BOOKS[Math.floor(r * 97) % BOOKS.length]!)));
  }
  return row;
};

export const cafe: Prefab[] = [
  piece('cafe.counter', 'Cafe counter', [
    box([4.2, 0.1, 0.62], [0, 0.05, -0.02], 'plastic.black'), box([4.2, 0.92, 0.66], [0, 0.56, 0], 'boards.teal'),
    ...many(6, (i) => decor(soft([0.62, 0.72, 0.03], [-1.75 + i * 0.7, 0.56, 0.335], 'paint.teal', 0.01))),
    soft([4.36, 0.05, 0.78], [0, 1.045, 0.02], 'marble', 0.012), decor(rod(0.04, 4.1, [0, 0.16, 0.42], 'gold', [0, 0, 90])),
    ...[-1.9, 0, 1.9].map((x) => decor(rod(0.03, 0.1, [x, 0.16, 0.38], 'gold', [90, 0, 0]))),
  ]),
  piece('cafe.display', 'Pastry case', [
    soft([1.1, 0.04, 0.5], [0, 0.02, 0], 'wood.oak', 0.01), decor(box([1.06, 0.012, 0.46], [0, 0.2, 0], 'glass')),
    box([1.1, 0.02, 0.5], [0, 0.41, 0], 'wood.oak'), decor(box([1.08, 0.36, 0.008], [0, 0.22, 0.24], 'glass')),
    ...[-0.54, 0.54].map((x) => decor(box([0.008, 0.36, 0.48], [x, 0.22, 0], 'glass'))),
    ...many(8, (i) => decor({ shape: 'sphere', size: [0.13, 0.055, 0.07], at: [-0.42 + i * 0.12, 0.065, 0.1], material: 'pastry', turn: [0, 60, 0] })),
    ...many(7, (i) => decor(turned([[0.035, 0], [0.045, 0.04], [0.05, 0.05], [0.03, 0.075], [0, 0.08]], [-0.4 + i * 0.13, 0.04, -0.1], i % 2 ? 'pastry' : 'wood.dark'))),
    ...many(6, (i) => decor(soft([0.1, 0.06, 0.08], [-0.38 + i * 0.15, 0.236, 0.02], i % 2 ? 'fabric.white' : 'pastry', 0.01))),
    ...many(6, (i) => decor(ball(0.026, [-0.38 + i * 0.15, 0.275, 0.02], 'paint.red'))),
  ], { placement: ANY }),
  piece('cafe.machine', 'Coffee machine', [
    soft([0.78, 0.36, 0.44], [0, 0.26, -0.04], 'steel', 0.05), soft([0.8, 0.05, 0.5], [0, 0.46, 0], 'chrome', 0.02), box([0.76, 0.05, 0.46], [0, 0.05, 0.02], 'plastic.black'),
    ...[-0.2, 0.2].flatMap((x) => [
      decor(rod(0.09, 0.08, [x, 0.26, 0.2], 'chrome')), decor(rod(0.026, 0.17, [x, 0.23, 0.29], 'wood.dark', [78, 0, 0])),
      decor(turned([[0.02, 0], [0.03, 0.05], [0.026, 0.05], [0, 0.01]], [x, 0.076, 0.18], 'ceramic')),
    ]),
    ...[-0.35, 0.35].map((x) => decor(rod(0.012, 0.22, [x, 0.22, 0.22], 'chrome', [12, 0, 0]))),
    ...many(8, (i) => decor(turned([[0.024, 0], [0.036, 0.055], [0.032, 0.055], [0, 0.01]], [-0.3 + (i % 4) * 0.2, 0.486, i < 4 ? -0.1 : 0.06], 'ceramic'))),
    decor(ball(0.05, [0, 0.36, 0.19], 'gold')),
  ], { placement: ANY }),
  piece('cafe.shelf', 'Wall shelf with jars', [
    box([2, 0.035, 0.26], [0, 0, 0.13], 'wood.oak'),
    ...many(9, (i) => (i % 3 === 2
      ? decor(turned([[0.05, 0], [0.055, 0.02], [0.05, 0.16], [0.03, 0.19], [0, 0.2]], [-0.85 + i * 0.21, 0.018, 0.13], ['ceramic', 'paint.teal', 'planter.clay'][i % 9 > 5 ? 0 : i % 2]!))
      : decor(rod(0.11, 0.17, [-0.85 + i * 0.21, 0.103, 0.13], ['kibble', 'pastry', 'leaf', 'wood.dark'][i % 4]!)))),
    ...many(9, (i) => (i % 3 === 2 ? [] : [decor(rod(0.115, 0.02, [-0.85 + i * 0.21, 0.198, 0.13], 'gold'))])).flat(),
  ], { placement: WALL }),
  piece('cafe.menu', 'Menu board', [
    decor(box([2, 1.15, 0.03], [0, 0, 0.015], 'paint.black')), ...[-1, 1].map((s) => decor(box([2.08, 0.05, 0.05], [0, s * 0.585, 0.025], 'wood.oak'))), ...[-1, 1].map((s) => decor(box([0.05, 1.2, 0.05], [s * 1.015, 0, 0.025], 'wood.oak'))),
    sign(1.8, 0.24, [0, 0.4, 0.034], 'Café Minou', '#f6e7bf', { font: 'Georgia, serif' }),
    sign(1.8, 0.75, [0, -0.13, 0.034], 'Flat white   3.20\nHot chocolate   3.50\nCarrot cake   3.80\nCats   always free', '#f1ece0', CHALK),
  ], { placement: WALL }),
  piece('cafe.fascia', 'Cafe sign', [
    decor(box([9.3, 0.6, 0.16], [0, 0.3, 0.08], 'boards.teal')), decor(box([9.4, 0.08, 0.24], [0, 0.64, 0.12], 'paint.white')), sign(4, 0.46, [0, 0.31, 0.165], 'Café Minou', '#f6e2ae'),
  ], { placement: WALL }),
  piece('cafe.awning', 'Awning', [
    decor({ ...box([6.1, 0.02, 1.5], [0, 0, 0.72], 'awning.green'), turn: [20, 0, 0] }), decor(box([6.1, 0.2, 0.015], [0, -0.35, 1.43], 'awning.green')),
    ...[-2.9, 2.9].map((x) => decor(rod(0.025, 1.35, [x, -0.32, 0.72], 'paint.black', [96, 0, 0]))),
  ], { placement: WALL }),
  piece('cafe.door', 'Open glass door', [
    ...[-1, 1].map((s) => box([0.09, 2.2, 0.05], [0.52 + s * 0.45, 1.12, 0], 'paint.teal')), box([0.98, 0.3, 0.05], [0.52, 0.17, 0], 'paint.teal'), decor(box([0.98, 0.1, 0.05], [0.52, 2.17, 0], 'paint.teal')),
    box([0.84, 1.8, 0.015], [0.52, 1.22, 0], 'glass'), decor(rod(0.025, 0.4, [0.92, 1.1, 0.05], 'gold')),
    sign(0.6, 0.3, [0.52, 1.35, 0.012], 'OPEN\ncats too', '#ffffff'),
  ]),
  piece('chalkboard', 'Pavement board', [box([0.8, 1.4, 0.5], [0, 0.7, 0], 'wood.oak'),
    sign(0.6, 0.9, [0.01, 0.86, 0.235], 'Today\nwarm croissants\n&\nchin scratches', '#f4efe2', { ...CHALK, turn: [-15, 0, 0] })], model('standing_chalkboard_01')),
  piece('parasol', 'Parasol', [
    rod(0.5, 0.08, [0, 0.04, 0], 'stone'), rod(0.05, 2.5, [0, 1.25, 0], 'wood.oak'),
    decor(turned([[1.4, 0], [1.42, 0.02], [0.8, 0.3], [0.05, 0.52], [0.05, 0.5], [0.8, 0.28], [1.4, 0]], [0, 2.02, 0], 'awning.green')), decor(ball(0.07, [0, 2.57, 0], 'wood.oak')),
  ]),
  piece('table.cafe', 'Round cafe table', [rod(0.78, 0.04, [0, 0.73, 0], 'wood.dark'), box([0.42, 0.7, 0.42], [0, 0.35, 0], 'wood.dark')], model('round_wooden_table_02')),
  piece('table.marble', 'Low marble table', [rod(1.04, 0.05, [0, 0.366, 0], 'marble'), rod(0.3, 0.34, [0, 0.17, 0], 'steel')], model('coffee_table_round_01', { scale: 0.8 })),
  piece('chair.white', 'White chair', [
    box([0.42, 0.05, 0.44], [0, 0.44, 0.02], 'paint.white'), box([0.4, 0.5, 0.05], [0, 0.72, -0.24], 'paint.white'),
    ...[[-0.18, -0.2], [0.18, -0.2], [-0.18, 0.2], [0.18, 0.2]].map(([x, z]) => box([0.04, 0.42, 0.04], [x!, 0.21, z!], 'paint.white')),
  ], { category: 'furniture', ...model('painted_wooden_chair_01'), components: [{ type: 'sleepable', at: [0, 0.465, 0.02], size: [0.2, 0.2] }] }),
  piece('stool.bar', 'Bar stool', [rod(0.42, 0.06, [0, 0.72, 0], 'wood.dark'), rod(0.1, 0.7, [0, 0.35, 0], 'wood.dark')], { category: 'furniture', ...model('bar_chair_round_01') }),
  piece('sofa.leather', 'Leather sofa', [
    box([1.44, 0.2, 0.6], [0, 0.31, 0.06], 'plastic.black'), box([1.7, 0.4, 0.16], [0, 0.5, -0.32], 'plastic.black'), ...[-1, 1].map((s) => box([0.18, 0.36, 0.7], [s * 0.8, 0.42, 0], 'plastic.black')),
  ], { category: 'furniture', ...model('sofa_02'), components: [{ type: 'sleepable', at: [0, 0.41, 0.08], size: [1.1, 0.25] }, { type: 'scratchable', at: [0, 0.1, 0.34], size: [1.4, 0.02], fun: 30 }] }),
  piece('lamp.industrial', 'Hanging lamp', [decor(rod(0.4, 0.3, [0, -1.1, 0], 'steel'))], { category: 'lighting', placement: ANY, ...model('hanging_industrial_lamp') }),
  // The café has many lamps, but two that really shine light all of it.
  piece('lamp.industrial.main', 'Bright hanging lamp', [decor(rod(0.4, 0.3, [0, -1.1, 0], 'steel'))], { category: 'lighting', placement: ANY, ...model('hanging_industrial_lamp'),
    components: [{ type: 'lamp', at: [0, -1.4, 0], power: 13, range: 13 }] }),
  piece('bulb', 'Warm bulb', [decor(ball(0.13, [0, 0, 0], 'glow.warm'))], { category: 'lighting', placement: ANY }),
  piece('bookcase', 'Bookcase', [
    box([1.2, 1.9, 0.02], [0, 0.95, -0.16], 'wood.dark'), ...[-0.6, 0.6].map((x) => box([0.03, 1.9, 0.32], [x, 0.95, 0], 'wood.dark')),
    ...[0.05, 0.5, 0.92, 1.34, 1.88].map((y) => box([1.2, 0.03, 0.32], [0, y, 0], 'wood.dark')),
    ...books(32, -0.56, 0.065, 0, 1), ...books(26, -0.56, 0.515, 0, 2), ...books(31, -0.56, 0.935, 0, 3), ...books(20, -0.56, 1.355, 0, 4),
    decor(turned([[0.04, 0], [0.08, 0.06], [0.05, 0.15], [0.03, 0.2], [0, 0.2]], [0.42, 1.355, 0], 'paint.teal')),
  ], { category: 'furniture' }),
  piece('plant.tall', 'Money tree', [rod(0.36, 0.36, [0, 0.18, 0], 'paint.teal')], { category: 'plants', ...model('pachira_aquatica_01', { nodes: ['pachira_aquatica_01_bark_c', 'pachira_aquatica_01_leaves_c'], center: true, scale: 1.3 }) }),
  piece('plant.pot', 'Round plant pot', [turned([[0, 0], [0.13, 0], [0.2, 0.2], [0.19, 0.36], [0.165, 0.36], [0.165, 0.3], [0, 0.3]], [0, 0, 0], 'paint.teal'), decor(rod(0.33, 0.02, [0, 0.31, 0], 'sand'))], { category: 'plants' }),
  piece('cake.carrot', 'Carrot cake', [rod(0.22, 0.1, [0, 0.05, 0], 'pastry')], { placement: ANY, ...model('carrot_cake') }),
  piece('cake.strawberry', 'Strawberry cake', [rod(0.24, 0.08, [0, 0.04, 0], 'paint.red')], { placement: ANY, ...model('strawberry_chocolate_cake') }),
  piece('cake.stand', 'Cake stand', [turned([[0, 0], [0.08, 0], [0.02, 0.03], [0.02, 0.09], [0.15, 0.1], [0.155, 0.12], [0, 0.115]], [0, 0, 0], 'porcelain')], { placement: ANY }),
  piece('till', 'Cash register', [box([0.44, 0.6, 0.42], [0.02, 0.3, 0.03], 'steel')], { placement: ANY, ...model('CashRegister_01', { scale: 0.72 }) }),
  piece('laptop', 'Old laptop', [box([0.4, 0.05, 0.28], [0, 0.03, 0], 'plastic.black')], { placement: ANY, ...model('classic_laptop', { nodes: ['classic_laptop', 'classic_laptop_screen'], scale: 0.62 }) }),
  piece('plate.croissant', 'Croissant on a plate', [decor(turned([[0, 0], [0.06, 0], [0.1, 0.016], [0.096, 0.018], [0.055, 0.006], [0, 0.006]], [0, 0, 0], 'porcelain')), decor({ shape: 'sphere', size: [0.15, 0.06, 0.07], at: [0, 0.035, 0], material: 'pastry' })], { placement: ANY }),
  piece('cat.cushion', 'Cat cushion', [decor(turned([[0, 0], [0.24, 0], [0.31, 0.05], [0.27, 0.11], [0.2, 0.06], [0, 0.05]], [0, 0, 0], 'cushion'))], { category: 'cat', components: [{ type: 'sleepable', at: [0, 0.045, 0], size: [0.1, 0.1] }] }),
  piece('cafe.panel', 'Wall panelling', [decor(box([1, 1.05, 0.02], [0, 0.525, 0.01], 'boards.teal')), decor(box([1, 0.05, 0.045], [0, 1.07, 0.022], 'paint.teal'))], { placement: WALL }),
];
