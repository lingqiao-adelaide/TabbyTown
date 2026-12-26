import type { ModelDef, PartDef, Prefab, Vec3Tuple } from '../../scene/schema';
import { FLOOR, WALL, ball, box, decor, jet, pool, rod, sign, turned } from './parts';

const piece = (id: string, name: string, parts: PartDef[], extra: Partial<Prefab> = {}): Prefab =>
  ({ id, name, category: 'street', body: 'fixed', placement: FLOOR, parts, ...extra });
const model = (file: string, extra: Partial<ModelDef> = {}): { model: ModelDef } => ({ model: { file, ...extra } });
const many = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));
const ring = <T>(n: number, r: number, make: (x: number, z: number, degrees: number) => T): T[] =>
  many(n, (i) => make(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, (-i / n) * 360));

/** Name of a road on a post, readable from both sides. */
const roadSign = (id: string, name: string, text: string): Prefab => piece(id, name, [
  rod(0.06, 2.5, [0, 1.25, 0], 'paint.black'), decor(box([1.1, 0.24, 0.03], [0, 2.35, 0], 'boards.green')),
  ...[1, -1].map((side) => sign(1, 0.18, [0, 2.35, side * 0.018], text, '#f3ecd8', { font: 'system-ui, sans-serif', turn: [0, side > 0 ? 0 : 180, 0] })),
]);

/** Bars over a pit, which cars drive over and cats do not. The invisible wall on it is only for them. */
const catGrid = (id: string, name: string, wide: number): Prefab => piece(id, name, [
  decor(box([wide, 0.012, 1.7], [0, 0.004, 0], 'paint.black')),
  ...many(11, (i) => decor(rod(0.06, wide, [0, 0.012, -0.75 + i * 0.15], 'steel', [0, 0, 90]))),
  { ...box([wide + 0.4, 3.4, 0.3], [0, 1.7, 0], 'steel'), hidden: true },
  ...[-1, 1].flatMap((side) => [
    box([0.12, 1.25, 0.12], [side * (wide / 2 - 0.14), 0.62, 0], 'paint.white'),
    decor(box([0.62, 0.34, 0.03], [side * (wide / 2 - 0.14), 1.05, 0], 'paint.white')),
    ...[1, -1].map((face) => sign(0.56, 0.28, [side * (wide / 2 - 0.14), 1.05, face * 0.018], 'CATS\nSTAY HERE', '#a02018', { font: 'system-ui, sans-serif', turn: [0, face > 0 ? 0 : 180, 0] })),
  ]),
]);

export const street: Prefab[] = [
  {
    // Shows the player that a cat can go in here. It faces -Z, like the houses.
    id: 'flap.door', name: 'Cat flap in a door', category: 'street', body: 'fixed', placement: { surface: 'wall', snap: 0.05 },
    parts: [
      decor(box([0.46, 0.5, 0.03], [0, 0.25, 0], 'paint.white')), decor(box([0.34, 0.38, 0.02], [0, 0.25, -0.012], 'glass.late')),
      decor(box([0.34, 0.03, 0.05], [0, 0.45, -0.015], 'steel')),
    ],
  },
  // Trees and planting
  piece('tree.street', 'Street tree', [rod(0.3, 1.8, [0, 0.9, 0], 'wood.dark')], {
    category: 'plants', ...model('jacaranda_tree_light', { scale: 0.34, far: { file: 'jacaranda_tree_far', beyond: 20 } }),
  }),
  piece('tree.park', 'Old park tree', [rod(0.5, 2.6, [0, 1.3, 0], 'wood.dark')], {
    category: 'plants', ...model('jacaranda_tree_light', { scale: 0.52, far: { file: 'jacaranda_tree_far', beyond: 24 } }),
  }),
  piece('shrub.wild', 'Wild shrub', [decor(rod(0.3, 0.4, [0, 0.2, 0], 'grass'))], { category: 'plants', ...model('shrub_02', { nodes: ['shrub_02_b'], center: true, scale: 0.7 }) }),
  piece('periwinkle', 'Periwinkle', [decor(rod(0.2, 0.2, [0, 0.1, 0], 'grass'))], { category: 'plants', ...model('periwinkle_plant', { nodes: ['periwinkle_plant_02_LOD0', 'periwinkle_plant_01_LOD0'], center: true, scale: 1.2 }) }),
  piece('planter.long', 'Long planter', [box([1.24, 0.44, 0.46], [0, 0.22, 0], 'wood.fence')], { category: 'garden', ...model('planter_box_02') }),
  piece('pot.clay', 'Clay pot', [rod(0.26, 0.2, [0, 0.1, 0], 'planter.clay')], { category: 'garden', ...model('planter_pot_clay') }),
  piece('tree.pit', 'Tree surround', [
    ...[-0.62, 0.62].map((v) => decor(box([1.32, 0.06, 0.08], [0, 0.02, v], 'stone'))),
    ...[-0.62, 0.62].map((v) => decor(box([0.08, 0.06, 1.32], [v, 0.02, 0], 'stone'))),
    decor(box([1.2, 0.02, 1.2], [0, 0.012, 0], 'gravel')),
  ]),
  // Furniture
  piece('bench.park', 'Park bench', [
    box([1.84, 0.05, 0.6], [-1.16, 0.43, 0], 'wood.oak'), { ...box([1.7, 0.36, 0.05], [-1.16, 0.68, -0.31], 'wood.oak'), turn: [-12, 0, 0] },
  ], {
    ...model('modular_street_seating', { nodes: ['crossbar', 'legs_single', 'legs_double', 'back_support_r', 'back_support_l', 'arm_rest_01', 'arm_rest_02', 'seat', 'seat_back'],
      shift: { legs_single: [0.16, 0, 0], arm_rest_01: [0.16, 0, 0], legs_double: [-0.16, 0, 0], arm_rest_02: [-0.16, 0, 0] } }),
    components: [{ type: 'sleepable', at: [-1.16, 0.46, 0.05], size: [1.4, 0.25] }],
  }),
  piece('lamp.wall', 'Wall lantern', [decor(box([0.3, 0.6, 0.5], [0, 0.5, 0.3], 'paint.black'))], { placement: WALL, ...model('street_lamp_02', { scale: 0.7 }), components: [{ type: 'lamp', at: [0, 0.5, 0.45], power: 10, range: 11 }] }),
  piece('cabinet.electric', 'Electricity box', [box([0.5, 1.12, 0.42], [0, 0.56, 0], 'plastic.blue')], model('utility_box_01')),
  piece('crate.wooden', 'Wooden crate', [box([0.8, 0.34, 0.4], [0, 0.17, 0], 'wood.fence')], model('wooden_crate_01')),
  piece('statue.cat', 'Stone cat', [rod(0.6, 0.9, [0, 0.45, 0], 'stone'), box([0.44, 0.8, 0.7], [0, 1.3, 0], 'stone')], { category: 'garden', ...model('concrete_cat_statue', { scale: 3 }) }),
  piece('plinth', 'Stone plinth', [box([0.9, 0.12, 0.9], [0, 0.06, 0], 'stone'), box([0.68, 0.7, 0.68], [0, 0.47, 0], 'sandstone'), box([0.8, 0.08, 0.8], [0, 0.86, 0], 'stone')], { category: 'garden' }),
  piece('postbox', 'Post box', [
    rod(0.44, 1.35, [0, 0.72, 0], 'paint.red'), rod(0.5, 0.1, [0, 0.05, 0], 'paint.black'),
    decor(turned([[0.27, 0], [0.27, 0.06], [0.2, 0.13], [0, 0.17]], [0, 1.38, 0], 'paint.red')),
    decor(box([0.24, 0.035, 0.02], [0, 1.22, 0.215], 'paint.black')), decor(box([0.2, 0.26, 0.02], [0, 0.92, 0.215], 'paper')),
  ]),
  piece('bollard', 'Bollard', [rod(0.14, 0.85, [0, 0.42, 0], 'paint.black'), decor(ball(0.17, [0, 0.88, 0], 'paint.black')), decor(rod(0.16, 0.05, [0, 0.7, 0], 'paper'))]),
  roadSign('sign.street', 'Street sign', 'WHISKER STREET'),
  roadSign('sign.lane', 'Lane sign', 'TABBY LANE'),
  roadSign('sign.mitten', 'Mitten Lane sign', 'MITTEN LANE'),
  piece('crossing', 'Zebra crossing', many(7, (i) => decor(box([2.8, 0.012, 0.5], [0, 0.004, -3 + i], 'paint.road')))),
  catGrid('road.grid', 'Grid across the street', 7), catGrid('lane.grid', 'Grid across the lane', 6),
  piece('road.dashes', 'Road marking', many(4, (i) => decor(box([1.6, 0.01, 0.12], [-6 + i * 4, 0.004, 0], 'paint.road')))),
  piece('wall.low', 'Low garden wall', [box([4, 0.55, 0.24], [0, 0.275, 0], 'brick.pale'), box([4.06, 0.07, 0.32], [0, 0.585, 0], 'stone')], { category: 'garden' }),
  piece('fruit-stand', 'Fruit stand', [
    { ...box([1.5, 0.04, 0.7], [0, 0.6, 0], 'wood.oak'), turn: [14, 0, 0] }, box([1.4, 0.55, 0.5], [0, 0.27, -0.05], 'wood.fence'),
    ...[[-0.48, 'fruit.orange'], [0, 'fruit.green'], [0.48, 'paint.red']].flatMap(([x, m]) =>
      many(20, (i) => decor(ball(0.075, [(x as number) - 0.16 + (i % 5) * 0.08, 0.66 - Math.floor(i / 5) * 0.033 + (i % 3) * 0.004, -0.2 + Math.floor(i / 5) * 0.13], m as string)))),
  ]),
  piece('flower-stand', 'Flower stand', [
    box([1.5, 0.3, 0.35], [0, 0.15, 0.2], 'wood.fence'), box([1.5, 0.6, 0.35], [0, 0.3, -0.15], 'wood.fence'),
    ...many(8, (i) => {
      const [x, y, z] = [-0.56 + (i % 4) * 0.37, i < 4 ? 0.6 : 0.3, i < 4 ? -0.15 : 0.2];
      const colour = ['fabric.red', 'gold', 'fabric.white', 'plastic.blue', 'fabric.towel', 'paint.wine', 'gold', 'fabric.white'][i]!;
      return [decor(rod(0.2, 0.2, [x, y + 0.1, z], 'steel')), ...ring(7, 0.07, (dx, dz) => decor(rod(0.008, 0.24, [x + dx, y + 0.3, z + dz], 'leaf', [dz * 90, 0, -dx * 90]))),
        ...ring(7, 0.1, (dx, dz) => decor(ball(0.065, [x + dx, y + 0.42 + (dx + dz) * 0.3, z + dz], colour))), decor(ball(0.07, [x, y + 0.46, z], colour))];
    }).flat(),
  ]),
  // Park
  piece('fountain', 'Fountain', [
    ...ring(12, 1.75, (x, z, a) => ({ ...box([0.28, 0.46, 0.96], [x, 0.23, z], 'sandstone'), turn: [0, a, 0] as [number, number, number] })),
    ...ring(12, 1.75, (x, z, a) => decor({ ...box([0.4, 0.06, 1.0], [x, 0.48, z], 'stone'), turn: [0, a, 0] })),
    rod(3.3, 0.1, [0, 0.05, 0], 'stone'), decor(rod(3.4, 0.02, [0, 0.4, 0], 'water.fountain')),
    turned([[0.4, 0], [0.32, 0.12], [0.16, 0.3], [0.14, 0.8], [0.26, 1], [0, 1]], [0, 0, 0], 'sandstone'),
    turned([[0.14, 0], [0.62, 0.16], [0.7, 0.26], [0.62, 0.26], [0.1, 0.1], [0, 0.1]], [0, 0.96, 0], 'sandstone'),
    decor(rod(1.3, 0.01, [0, 1.205, 0], 'water.clear')), decor(rod(0.12, 0.5, [0, 1.4, 0], 'sandstone')), decor(ball(0.22, [0, 1.7, 0], 'stone')),
    // Up from the top into the bowl, and over its rim into the basin.
    jet(0.55, [0, 1.78, 0]), decor(turned([[0.36, 0.95], [0.46, 0.9], [0.55, 0.62], [0.6, 0]], [0, 1.21, 0], 'water.fall')),
    decor(turned([[0.66, 0.83], [0.74, 0.82], [0.82, 0.68], [0.88, 0.4], [0.91, 0]], [0, 0.41, 0], 'water.fall')),
  ], { category: 'garden', components: pool(3.1, 3.1, 0.41, 0.52) }),
  piece('gazebo', 'Bandstand', [
    rod(5, 0.16, [0, 0.08, 0], 'stone'), rod(4.7, 0.16, [0, 0.24, 0], 'wood.oak'),
    ...ring(8, 2.15, (x, z) => rod(0.13, 2.5, [x, 1.55, z], 'boards.white')),
    ...ring(8, 2.05, (x, z, a) => decor({ ...box([0.06, 0.16, 1.7], [x, 2.72, z], 'boards.white'), turn: [0, a, 0] })),
    decor(turned([[2.75, 0], [2.75, 0.08], [1.4, 0.75], [0.25, 1.45], [0, 1.5]], [0, 2.78, 0], 'roof.slate')),
    decor(turned([[0, 0], [2.7, 0]], [0, 2.78, 0], 'boards.white')), decor(ball(0.26, [0, 4.35, 0], 'gold')),
  ], { category: 'garden' }),
  piece('sandpit', 'Sandpit', [
    ...[-1.3, 1.3].flatMap((v) => [box([2.75, 0.16, 0.14], [0, 0.08, v], 'wood.fence'), box([0.14, 0.16, 2.75], [v, 0.08, 0], 'wood.fence')]),
    decor(box([2.5, 0.04, 2.5], [0, 0.03, 0], 'sand')),
  ], { category: 'garden', components: [{ type: 'toilet', at: [0, 0, 0], size: [2.1, 2.1], dirty: true }] }),
  piece('garden.gate', 'Open gate', [
    ...[0, 1, 2, 3, 4].map((i) => box([0.13, 1.1, 0.03], [0.1 + i * 0.2, 0.62, 0], 'boards.white')), decor(box([1, 0.09, 0.04], [0.5, 0.35, 0.03], 'boards.white')), decor(box([1, 0.09, 0.04], [0.5, 0.92, 0.03], 'boards.white')),
  ], { category: 'garden' }),
  // Who lives here. The words are written while playing, with World.write.
  piece('home.plate', 'Name plate', [
    ...[-0.5, 0.5].map((x) => rod(0.05, 1.1, [x, 0.55, 0], 'wood.dark')), box([0.96, 0.4, 0.035], [0, 0.86, 0], 'boards.white'),
    ...[1, -1].map((side) => sign(0.84, 0.34, [0, 0.86, side * 0.02], 'Home', '#3a2a1c', { turn: [0, side > 0 ? 0 : 180, 0] })),
  ], { category: 'garden' }),
  // Village green
  piece('pond.large', 'Duck pond', [decor(rod(7, 0.02, [0, 0.005, 0], 'water.lake')), jet(0.75, [0, 0, 0])], {
    category: 'garden', components: pool(6.8, 5, 0.015),
  }),
  piece('slide', 'Slide', [
    box([0.9, 0.08, 0.9], [0, 1.3, -1.1], 'wood.oak'),
    ...[-0.4, 0.4].flatMap((x) => [-1.5, -0.7].map((z) => rod(0.09, z < -1 ? 2 : 1.3, [x, z < -1 ? 1 : 0.65, z], 'wood.dark'))),
    decor(rod(0.05, 0.8, [0, 1.95, -1.5], 'wood.dark', [0, 0, 90])),
    ...many(3, (i) => box([0.8, 0.07, 0.3], [0, 0.32 + i * 0.32, -2.28 + i * 0.26], 'wood.oak')),
    ...[-0.36, 0.36].map((x) => decor({ ...box([0.06, 1.5, 0.08], [x, 0.62, -2.0], 'wood.dark'), turn: [38, 0, 0] })),
    { ...box([0.6, 0.05, 2.5], [0, 0.72, 0.38], 'steel'), turn: [28, 0, 0] },
    ...[-0.32, 0.32].map((x) => ({ ...box([0.05, 0.18, 2.5], [x, 0.78, 0.38], 'paint.red'), turn: [28, 0, 0] as Vec3Tuple })),
  ], { category: 'garden' }),
  piece('swings', 'Swings', [
    ...[-1.7, 1.7].flatMap((x) => [-1, 1].map((s) => ({ ...rod(0.09, 2.45, [x, 1.15, s * 0.42], 'wood.dark'), turn: [-s * 20, 0, 0] as Vec3Tuple }))),
    rod(0.1, 3.6, [0, 2.25, 0], 'wood.dark', [0, 0, 90]),
    ...[-0.75, 0.75].flatMap((x) => [box([0.5, 0.05, 0.24], [x, 0.44, 0], 'boards.teal'), ...[-0.21, 0.21].map((dx) => decor(rod(0.018, 1.78, [x + dx, 1.35, 0], 'chrome')))]),
  ], { category: 'garden', components: [{ type: 'sleepable', at: [-0.75, 0.47, 0], size: [0.3, 0.1] }, { type: 'sleepable', at: [0.75, 0.47, 0], size: [0.3, 0.1] }] }),
  piece('log', 'Fallen log', [rod(0.44, 2.4, [0, 0.2, 0], 'wood.dark', [0, 0, 90])], { category: 'garden', components: [{ type: 'scratchable', at: [0, 0.2, 0.2], size: [1.8, 0.1] }] }),
];
