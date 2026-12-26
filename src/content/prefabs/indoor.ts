import type { ModelDef, PartDef, Prefab, Vec3Tuple } from '../../scene/schema';

const floor = { surface: 'floor', snap: 0.05 } as const;
const wall = { surface: 'wall', snap: 0.05 } as const;
const any = { surface: 'any', snap: 0.01 } as const;

const box = (size: Vec3Tuple, at: Vec3Tuple, material: string): PartDef => ({ shape: 'box', size, at, material });
const soft = (size: Vec3Tuple, at: Vec3Tuple, material: string, radius = 0.03): PartDef => ({ shape: 'rounded', size, at, material, radius });
const rod = (d: number, h: number, at: Vec3Tuple, material: string, turn?: Vec3Tuple): PartDef => ({
  shape: 'cylinder', size: [d, h, d], at, material, ...(turn && { turn }),
});
const decor = (part: PartDef): PartDef => ({ ...part, solid: false });
/** Turned shape such as a bowl or basin. `profile` is [radius, height] from its base. */
const turned = (profile: [number, number][], at: Vec3Tuple, material: string): PartDef => {
  const width = Math.max(...profile.map(([r]) => r)) * 2;
  const height = Math.max(...profile.map(([, h]) => h));
  return { shape: 'lathe', size: [width, height, width], at: [at[0], at[1] + height / 2, at[2]], material, profile };
};
const piece = (
  id: string, name: string, category: string, parts: PartDef[], extra: Partial<Prefab> = {},
): Prefab => ({ id, name, category, body: 'fixed', placement: floor, parts, ...extra });
const model = (file: string, extra: Partial<ModelDef> = {}): { model: ModelDef } => ({ model: { file, ...extra } });
const picture = (id: string, name: string, file: string): Prefab =>
  piece(id, name, 'decor', [decor(box([0.6, 0.45, 0.03], [0, 0, 0.015], 'wood.dark'))], { ...model(file), placement: wall });

const doors = (count: number, width: number, height: number, y: number, z: number): PartDef[] =>
  Array.from({ length: count }, (_, i) => {
    const w = width / count;
    const x = -width / 2 + w * (i + 0.5);
    return [
      decor(soft([w - 0.012, height, 0.022], [x, y, z], 'paint.sage', 0.006)),
      decor(rod(0.012, 0.13, [x + (i % 2 ? -1 : 1) * (w / 2 - 0.05), y + height * 0.28, z + 0.03], 'chrome')),
    ];
  }).flat();

const bowl: [number, number][] = [
  [0, 0.004], [0.078, 0], [0.085, 0.006], [0.074, 0.05], [0.069, 0.053], [0.064, 0.05], [0.058, 0.018], [0, 0.014],
];

export const indoor: Prefab[] = [
  // Living room
  piece('sofa.linen', 'Linen sofa', 'furniture', [
    soft([2, 0.16, 0.86], [0, 0.28, 0], 'fabric.sofa', 0.04),
    soft([0.81, 0.15, 0.66], [-0.41, 0.42, 0.08], 'fabric.sofa', 0.055),
    soft([0.81, 0.15, 0.66], [0.41, 0.42, 0.08], 'fabric.sofa', 0.055),
    soft([2, 0.62, 0.17], [0, 0.55, -0.35], 'fabric.sofa', 0.06),
    { ...soft([0.78, 0.4, 0.17], [-0.41, 0.68, -0.21], 'fabric.sofa', 0.075), turn: [-9, 0, 0] },
    { ...soft([0.78, 0.4, 0.17], [0.41, 0.68, -0.21], 'fabric.sofa', 0.075), turn: [-9, 0, 0] },
    soft([0.19, 0.42, 0.86], [-0.92, 0.42, 0], 'fabric.sofa', 0.07),
    soft([0.19, 0.42, 0.86], [0.92, 0.42, 0], 'fabric.sofa', 0.07),
    ...[[-0.9, -0.36], [0.9, -0.36], [-0.9, 0.36], [0.9, 0.36]].map(([x, z]) => rod(0.045, 0.2, [x!, 0.1, z!], 'wood.oak')),
  ], {
    components: [
      { type: 'sleepable', at: [0, 0.5, 0.08], size: [1.6, 0.6] },
      { type: 'scratchable', at: [0, 0.1, 0.43], size: [1.8, 0.02], fun: 30 },
    ],
  }),
  piece('cushions', 'Patterned cushions', 'decor', [decor(soft([0.4, 0.4, 0.12], [0, 0.2, 0], 'fabric.red'))], model('throw_pillows_01', { center: true, scale: 0.85 })),
  piece('table.coffee', 'Coffee table', 'furniture', [box([0.6, 0.05, 1.2], [0, 0.365, 0], 'wood.oak')], model('modern_coffee_table_01')),
  piece('chair.lounge', 'Lounge chair', 'furniture', [
    box([0.6, 0.1, 0.55], [0, 0.42, 0.08], 'wood.dark'),
    { ...box([0.6, 0.75, 0.1], [0, 0.78, -0.32], 'wood.dark'), turn: [-18, 0, 0] },
    rod(0.1, 0.36, [0, 0.18, 0.05], 'steel'),
  ], { ...model('mid_century_lounge_chair'), components: [{ type: 'sleepable', at: [0, 0.47, 0.08], size: [0.4, 0.35] }] }),
  piece('sideboard', 'Sideboard', 'furniture', [box([2.44, 0.52, 0.5], [0, 0.42, 0], 'wood.dark')], model('modern_wooden_cabinet')),
  piece('television', 'Old television', 'electronics', [box([0.4, 0.4, 0.33], [0, 0.2, -0.05], 'plastic.black')], model('television_02')),
  piece('shelves.cube', 'Cube shelves', 'furniture', [box([0.38, 1.56, 1.08], [0, 0.78, 0], 'wood.oak')], model('wooden_display_shelves_01')),
  piece('rug.teddy', 'Soft rug', 'decor', [decor(soft([2.3, 0.024, 1.6], [0, 0.008, 0], 'teddy', 0.01))], {
    components: [{ type: 'sleepable', at: [0, 0, 0], size: [2, 1.3] }],
  }),
  piece('cat-tree', 'Cat tree', 'cat', [
    soft([0.6, 0.06, 0.5], [0, 0.03, 0], 'teddy', 0.02),
    rod(0.09, 0.62, [-0.18, 0.37, -0.1], 'rope'),
    rod(0.09, 1.2, [0.18, 0.66, 0.08], 'rope'),
    soft([0.42, 0.06, 0.4], [-0.12, 0.7, -0.03], 'teddy', 0.025),
    soft([0.46, 0.06, 0.44], [0.1, 1.29, 0.03], 'teddy', 0.025),
    decor(rod(0.006, 0.16, [-0.28, 0.6, 0.1], 'fabric.white')),
    decor({ shape: 'sphere', size: [0.045, 0.045, 0.045], at: [-0.28, 0.51, 0.1], material: 'fabric.red' }),
  ], {
    components: [
      { type: 'scratchable', at: [0.18, 0.06, 0.08], size: [0.09, 0.09], fun: 20 },
      { type: 'sleepable', at: [-0.12, 0.73, -0.03], size: [0.3, 0.3] },
      { type: 'sleepable', at: [0.1, 1.32, 0.03], size: [0.3, 0.3] },
    ],
  }),
  piece('scratching-post', 'Scratching post', 'cat', [
    soft([0.4, 0.045, 0.4], [0, 0.0225, 0], 'teddy', 0.018),
    rod(0.1, 0.62, [0, 0.35, 0], 'rope'),
    soft([0.17, 0.05, 0.17], [0, 0.68, 0], 'teddy', 0.02),
  ], { components: [{ type: 'scratchable', at: [0, 0.045, 0], size: [0.1, 0.1], fun: 20 }] }),
  piece('lamp.pendant', 'Pendant lamp', 'lighting', [decor({ shape: 'sphere', size: [0.42, 0.42, 0.42], at: [0, 0.43, 0], material: 'ceramic' })], { ...model('modern_ceiling_lamp_01'), placement: any, components: [{ type: 'lamp', at: [0, 0.12, 0], power: 12, range: 12 }] }),
  piece('lamp.desk', 'Desk lamp', 'lighting', [decor(rod(0.16, 0.4, [0, 0.2, 0], 'steel'))], { ...model('desk_lamp_arm_01', { center: true, scale: 0.7 }), components: [{ type: 'lamp', at: [0, 0.42, 0.24], power: 3, range: 7 }] }),
  picture('picture.house', 'Framed photo', 'hanging_picture_frame_02'),
  picture('picture.landscape', 'Landscape painting', 'fancy_picture_frame_01'),
  picture('mirror', 'Mirror', 'ornate_mirror_01'),
  picture('clock.wall', 'Wall clock', 'wall_clock'),

  // Kitchen
  piece('table.wood', 'Wooden table', 'furniture', [box([1.13, 0.06, 0.7], [0, 0.77, 0], 'wood.oak'),
    ...[[-0.52, -0.3], [0.52, -0.3], [-0.52, 0.3], [0.52, 0.3]].map(([x, z]) => box([0.06, 0.74, 0.06], [x!, 0.37, z!], 'wood.oak'))], model('wooden_table_02')),
  piece('chair.leather', 'Leather chair', 'furniture', [
    box([0.42, 0.08, 0.42], [0, 0.45, 0.03], 'wood.dark'), box([0.42, 0.5, 0.07], [0, 0.72, -0.24], 'wood.dark'),
    ...[[-0.18, -0.2], [0.18, -0.2], [-0.18, 0.2], [0.18, 0.2]].map(([x, z]) => box([0.04, 0.41, 0.04], [x!, 0.205, z!], 'wood.dark')),
  ], { ...model('dining_chair_02'), components: [{ type: 'sleepable', at: [0, 0.49, 0.04], size: [0.25, 0.25] }] }),
  piece('counter.sink', 'Counter with sink', 'kitchen', [
    box([2, 0.1, 0.52], [0, 0.05, -0.03], 'plastic.black'),
    box([2, 0.76, 0.58], [0, 0.48, 0], 'paint.sage'),
    ...doors(4, 2, 0.72, 0.48, 0.3),
    box([2.02, 0.04, 0.64], [0, 0.88, 0.01], 'marble'),
    decor(box([0.5, 0.006, 0.4], [0.45, 0.9, 0.02], 'steel')),
    decor(box([0.44, 0.004, 0.34], [0.45, 0.904, 0.02], 'plastic.black')),
    decor(rod(0.028, 0.26, [0.45, 1.03, -0.22], 'chrome')),
    decor(rod(0.022, 0.18, [0.45, 1.15, -0.14], 'chrome', [90, 0, 0])),
    decor(rod(0.022, 0.05, [0.45, 1.13, -0.055], 'chrome')),
    decor(rod(0.008, 0.21, [0.45, 1.0, -0.055], 'water.clear')),
  ], { components: [{ type: 'drinkable', at: [0.45, 0.9, -0.02], size: [0.02, 0.02] }] }),
  piece('counter.small', 'Small counter', 'kitchen', [
    box([0.6, 0.1, 0.52], [0, 0.05, -0.03], 'plastic.black'), box([0.6, 0.76, 0.58], [0, 0.48, 0], 'paint.sage'),
    ...doors(1, 0.6, 0.72, 0.48, 0.3), box([0.61, 0.04, 0.64], [0, 0.88, 0.01], 'marble'),
  ]),
  piece('cupboard.wall', 'Wall cupboard', 'kitchen', [box([1, 0.6, 0.33], [0, 0.3, 0], 'paint.sage'), ...doors(2, 1, 0.57, 0.3, 0.175)], { placement: wall }),
  piece('stove', 'Stove', 'kitchen', [box([0.5, 0.86, 0.6], [0, 0.43, 0], 'ceramic')], {
    ...model('electric_stove'), components: [{ type: 'hazard', at: [0, 0.86, 0], size: [0.5, 0.56], damage: 16, line: 'Ouch! The stove is hot.' }],
  }),
  piece('fridge.modern', 'Tall fridge', 'kitchen', [
    soft([0.7, 1.8, 0.62], [0, 0.92, 0], 'ceramic', 0.03),
    decor(soft([0.68, 1.12, 0.04], [0, 1.24, 0.32], 'ceramic', 0.018)),
    decor(soft([0.68, 0.62, 0.04], [0, 0.35, 0.32], 'ceramic', 0.018)),
    decor(rod(0.018, 0.5, [-0.28, 1.1, 0.365], 'chrome')),
    decor(rod(0.018, 0.3, [-0.28, 0.48, 0.365], 'chrome')),
  ]),
  piece('microwave', 'Microwave', 'kitchen', [box([0.55, 0.28, 0.38], [0, 0.14, 0], 'plastic.black')], model('vintage_microwave', { scale: 0.52 })),
  piece('bowl.food', 'Food bowl', 'cat', [
    turned(bowl, [0, 0, 0], 'fabric.red'),
    decor({ ...rod(0.125, 0.028, [0, 0.026, 0], 'kibble'), fill: true }),
  ], { components: [{ type: 'container', start: 100, uses: 34 }, { type: 'edible', at: [0, 0.03, 0], size: [0.02, 0.02], food: 55 }] }),
  piece('bowl.water', 'Water bowl', 'cat', [
    turned(bowl, [0, 0, 0], 'porcelain'),
    decor({ ...rod(0.128, 0.03, [0, 0.027, 0], 'water.clear'), fill: true }),
  ], { components: [{ type: 'container', start: 100, uses: 25 }, { type: 'drinkable', at: [0, 0.03, 0], size: [0.02, 0.02] }] }),

  // Bedroom
  piece('bed.double', 'Double bed', 'furniture', [
    soft([1.66, 0.95, 0.07], [0, 0.6, -1.02], 'wood.oak', 0.03),
    box([1.62, 0.1, 2], [0, 0.29, 0], 'wood.oak'),
    ...[[-0.74, -0.9], [0.74, -0.9], [-0.74, 0.92], [0.74, 0.92]].map(([x, z]) => rod(0.06, 0.24, [x!, 0.12, z!], 'wood.oak')),
    soft([1.56, 0.2, 1.96], [0, 0.42, 0.01], 'fabric.white', 0.06),
    soft([1.68, 0.17, 1.36], [0, 0.47, 0.34], 'fabric.duvet', 0.07),
    decor(soft([1.62, 0.05, 0.26], [0, 0.545, -0.28], 'fabric.white', 0.024)),
    { ...soft([0.66, 0.14, 0.42], [-0.38, 0.58, -0.74], 'fabric.white', 0.065), turn: [14, 0, 0] },
    { ...soft([0.66, 0.14, 0.42], [0.38, 0.58, -0.74], 'fabric.white', 0.065), turn: [14, 0, 0] },
  ], { components: [{ type: 'sleepable', at: [0, 0.555, 0.35], size: [1.5, 1.1] }] }),
  piece('nightstand', 'Bedside table', 'furniture', [box([0.54, 0.05, 0.45], [0, 0.525, 0], 'wood.oak'), box([0.54, 0.04, 0.45], [0, 0.1, 0], 'wood.oak')], model('side_table_01')),
  piece('drawers.tall', 'Tall drawers', 'furniture', [box([1.14, 0.75, 0.46], [0, 0.76, 0], 'wood.oak'), box([1.1, 0.03, 0.4], [0, 1.45, 0], 'wood.oak'), box([1.1, 0.03, 0.4], [0, 1.83, 0], 'wood.oak')], model('drawer_cabinet')),
  piece('basket', 'Wicker basket', 'decor', [box([0.38, 0.12, 0.3], [0, 0.06, 0], 'rope')], model('wicker_basket_01')),
  piece('den', 'Cardboard den', 'cat', [
    box([0.6, 0.012, 0.5], [0, 0.006, 0], 'cardboard'),
    box([0.6, 0.3, 0.012], [0, 0.15, -0.25], 'cardboard'),
    box([0.012, 0.3, 0.5], [-0.3, 0.15, 0], 'cardboard'),
    box([0.012, 0.3, 0.5], [0.3, 0.15, 0], 'cardboard'),
    box([0.6, 0.07, 0.012], [0, 0.035, 0.25], 'cardboard'),
    decor({ ...box([0.6, 0.16, 0.008], [0, 0.34, -0.32], 'cardboard'), turn: [-50, 0, 0] }),
    decor({ ...box([0.008, 0.16, 0.5], [-0.37, 0.34, 0], 'cardboard'), turn: [0, 0, 50] }),
    decor(soft([0.54, 0.05, 0.44], [0, 0.03, 0], 'fabric.duvet', 0.022)),
  ], { components: [{ type: 'den', at: [0, 0.03, 0], size: [0.5, 0.4] }, { type: 'sleepable', at: [0, 0.03, 0], size: [0.35, 0.3] }] }),

  // Bathroom
  piece('toilet', 'Toilet', 'bathroom', [
    { ...turned([[0, 0], [0.12, 0], [0.11, 0.1], [0.13, 0.25], [0.185, 0.38], [0.185, 0.4], [0, 0.4]], [0, 0, 0.08], 'porcelain') },
    soft([0.36, 0.035, 0.42], [0, 0.42, 0.06], 'porcelain', 0.016),
    soft([0.4, 0.42, 0.19], [0, 0.58, -0.24], 'porcelain', 0.03),
    soft([0.42, 0.04, 0.21], [0, 0.805, -0.24], 'porcelain', 0.016),
    decor(rod(0.04, 0.015, [0, 0.83, -0.24], 'chrome')),
    box([0.2, 0.38, 0.24], [0, 0.19, -0.2], 'porcelain'),
  ]),
  piece('basin', 'Wash basin', 'bathroom', [
    box([0.8, 0.62, 0.44], [0, 0.45, 0], 'wood.oak'), ...[-0.2, 0.2].map((x) => decor(soft([0.385, 0.58, 0.02], [x, 0.45, 0.23], 'wood.oak', 0.006))),
    box([0.76, 0.14, 0.38], [0, 0.07, -0.02], 'plastic.black'),
    soft([0.84, 0.04, 0.48], [0, 0.78, 0], 'marble', 0.01),
    turned([[0, 0.012], [0.12, 0], [0.19, 0.1], [0.2, 0.11], [0.185, 0.11], [0.11, 0.03], [0, 0.03]], [0, 0.8, 0.02], 'porcelain'),
    decor(rod(0.026, 0.22, [0, 0.91, -0.19], 'chrome')), decor(rod(0.02, 0.13, [0, 1.01, -0.135], 'chrome', [90, 0, 0])),
  ]),
  piece('bathtub', 'Bathtub', 'bathroom', [
    soft([1.7, 0.1, 0.78], [0, 0.06, 0], 'porcelain', 0.04),
    soft([1.7, 0.52, 0.09], [0, 0.29, -0.345], 'porcelain', 0.04), soft([1.7, 0.52, 0.09], [0, 0.29, 0.345], 'porcelain', 0.04),
    soft([0.12, 0.52, 0.78], [-0.79, 0.29, 0], 'porcelain', 0.045), soft([0.12, 0.52, 0.78], [0.79, 0.29, 0], 'porcelain', 0.045),
    decor(rod(0.03, 0.2, [-0.79, 0.64, 0], 'chrome')), decor(rod(0.024, 0.16, [-0.72, 0.73, 0], 'chrome', [0, 0, 90])),
  ]),
  piece('litter-box', 'Litter box', 'cat', [
    box([0.56, 0.02, 0.42], [0, 0.01, 0], 'plastic.blue'),
    soft([0.56, 0.12, 0.02], [0, 0.06, -0.2], 'plastic.blue', 0.009), soft([0.56, 0.12, 0.02], [0, 0.06, 0.2], 'plastic.blue', 0.009),
    soft([0.02, 0.12, 0.42], [-0.27, 0.06, 0], 'plastic.blue', 0.009), soft([0.02, 0.12, 0.42], [0.27, 0.06, 0], 'plastic.blue', 0.009),
    box([0.53, 0.04, 0.39], [0, 0.035, 0], 'sand'),
  ], { components: [{ type: 'toilet', at: [0, 0.055, 0], size: [0.2, 0.12] }] }),
  piece('towel-rail', 'Towel rail', 'bathroom', [
    decor(rod(0.02, 0.7, [0, 0, 0.06], 'chrome', [0, 0, 90])), decor(soft([0.5, 0.62, 0.035], [0, -0.28, 0.065], 'fabric.towel', 0.016)),
  ], { placement: wall }),
  piece('bath-mat', 'Bath mat', 'bathroom', [decor(soft([0.9, 0.022, 0.55], [0, 0.008, 0], 'fabric.towel', 0.01))]),

  // Garden toilet
  piece('dirt-patch', 'Dirt patch', 'garden', [decor({ shape: 'cylinder', size: [1, 0.02, 0.7], at: [0, 0.006, 0], material: 'sand' })], {
    components: [{ type: 'toilet', at: [0, 0, 0], size: [0.5, 0.4], dirty: true }],
  }),
];
