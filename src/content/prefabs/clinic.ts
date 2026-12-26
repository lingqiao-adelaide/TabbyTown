import type { ComponentDef, PartDef, Prefab } from '../../scene/schema';
import { ANY, FLOOR, WALL, ball, box, decor, rod, sign, soft, turned } from './parts';

const piece = (id: string, name: string, parts: PartDef[], components: ComponentDef[] = [], extra: Partial<Prefab> = {}): Prefab =>
  ({ id, name, category: 'clinic', body: 'fixed', placement: FLOOR, parts, components, ...extra });

const CROSS = (x: number, y: number, z: number, size: number): PartDef[] => [
  decor(box([size, size * 0.32, 0.012], [x, y, z], 'paint.green')), decor(box([size * 0.32, size, 0.012], [x, y, z], 'paint.green')),
];

/** A row of medicine bottles and boxes on a shelf. */
const medicines = (y: number, seed: number): PartDef[] => Array.from({ length: 8 }, (_, i) => {
  const r = Math.abs(Math.sin((i + 1) * 7.7 + seed * 3.1));
  const x = -0.4 + i * 0.114;
  const tall = 0.09 + r * 0.09;
  if (r > 0.6) return [decor(box([0.085, tall, 0.1], [x, y + tall / 2, 0], r > 0.8 ? 'paint.white' : 'plastic.blue'))];
  return [
    decor(rod(0.06, tall, [x, y + tall / 2, 0], ['paint.mustard', 'porcelain', 'paint.teal'][Math.floor(r * 50) % 3]!)),
    decor(rod(0.045, 0.02, [x, y + tall + 0.01, 0], 'paint.white')),
  ];
}).flat();

/** What a pet clinic needs. */
export const clinic: Prefab[] = [
  // Low and open, so that a cat that wakes up in it can look round the room.
  piece('bed.patient', 'Patient bed', [
    soft([0.8, 0.07, 0.62], [0, 0.035, 0], 'steel', 0.02), decor(soft([0.7, 0.05, 0.52], [0, 0.085, 0], 'fabric.towel', 0.024)),
    ...[-1, 1].map((s) => decor(soft([0.05, 0.11, 0.62], [s * 0.385, 0.07, 0], 'plastic.blue', 0.024))),
    decor(soft([0.8, 0.11, 0.05], [0, 0.07, -0.295], 'plastic.blue', 0.024)),
  ], [{ type: 'sleepable', at: [0, 0.085, 0], size: [0.4, 0.2] }]),
  piece('table.exam', 'Examination table', [
    soft([1.3, 0.05, 0.62], [0, 0.895, 0], 'steel', 0.015), decor(soft([1.1, 0.012, 0.5], [0, 0.924, 0], 'plastic.blue', 0.005)),
    box([0.3, 0.8, 0.26], [0, 0.45, 0], 'paint.white'), box([0.86, 0.06, 0.5], [0, 0.03, 0], 'steel'),
  ]),
  piece('cabinet.medicine', 'Medicine cabinet', [
    box([1, 1.9, 0.02], [0, 0.95, -0.17], 'paint.white'), ...[-0.5, 0.5].map((x) => box([0.03, 1.9, 0.36], [x, 0.95, 0], 'paint.white')),
    ...[0.03, 0.78, 1.14, 1.5, 1.885].map((y) => box([1, 0.03, 0.36], [0, y, 0], 'paint.white')),
    box([0.97, 0.72, 0.34], [0, 0.41, 0], 'paint.white'),
    ...[-1, 1].flatMap((s) => [decor(soft([0.47, 0.7, 0.02], [s * 0.24, 0.41, 0.18], 'paint.sage', 0.005)), decor(rod(0.012, 0.14, [s * 0.05, 0.6, 0.2], 'chrome'))]),
    ...medicines(0.795, 1), ...medicines(1.155, 2), ...medicines(1.515, 3), ...CROSS(0, 2.02, 0.05, 0.16),
  ]),
  piece('desk.reception', 'Reception desk', [
    box([1.9, 0.9, 0.06], [0, 0.45, 0.3], 'boards.white'), box([1.9, 0.04, 0.62], [0, 0.76, 0], 'wood.oak'),
    soft([2, 0.04, 0.3], [0, 1.02, 0.27], 'wood.oak', 0.01), decor(box([1.9, 0.12, 0.05], [0, 0.94, 0.3], 'boards.white')),
    ...[-1, 1].map((s) => box([0.05, 0.76, 0.62], [s * 0.925, 0.38, 0], 'boards.white')),
    ...CROSS(0, 0.55, 0.337, 0.3),
  ]),
  piece('scale.pet', 'Pet scale', [
    soft([0.7, 0.05, 0.5], [0, 0.025, 0], 'steel', 0.012), decor(soft([0.6, 0.008, 0.42], [0, 0.052, 0], 'plastic.black', 0.003)),
    rod(0.03, 0.9, [0, 0.45, -0.3], 'steel'), soft([0.22, 0.12, 0.05], [0, 0.94, -0.3], 'paint.white', 0.012),
    sign(0.16, 0.06, [0, 0.945, -0.272], '4.0 kg', '#1c3b2a', { font: 'monospace' }),
  ]),
  piece('stand.drip', 'Drip stand', [
    rod(0.025, 1.7, [0, 0.85, 0], 'chrome'), decor(rod(0.02, 0.36, [0, 1.68, 0], 'chrome', [0, 0, 90])),
    ...[0, 72, 144, 216, 288].map((a) => decor({ ...box([0.03, 0.025, 0.24], [Math.sin((a * Math.PI) / 180) * 0.12, 0.05, Math.cos((a * Math.PI) / 180) * 0.12], 'chrome'), turn: [0, a, 0] })),
    decor(soft([0.12, 0.2, 0.035], [0.15, 1.52, 0], 'porcelain', 0.016)), decor(rod(0.006, 0.7, [0.15, 1.07, 0], 'porcelain')),
  ]),
  piece('lamp.exam', 'Examination lamp', [
    decor(rod(0.04, 0.7, [0, -0.35, 0], 'paint.white')), decor(turned([[0, 0.1], [0.12, 0.1], [0.27, 0.02], [0.27, 0], [0.25, 0], [0, 0.03]], [0, -0.8, 0], 'paint.white')),
    decor(rod(0.44, 0.012, [0, -0.795, 0], 'glow.warm')),
  ], [{ type: 'lamp', at: [0, -0.95, 0], power: 11, range: 10 }], { category: 'lighting', placement: ANY }),
  piece('lamp.panel', 'Ceiling panel', [decor(box([1.2, 0.05, 0.34], [0, -0.025, 0], 'paint.white')), decor(box([1.12, 0.012, 0.27], [0, -0.055, 0], 'glow.warm'))],
    [{ type: 'lamp', at: [0, -0.3, 0], power: 10, range: 10 }], { category: 'lighting', placement: ANY }),
  piece('carrier', 'Pet carrier', [
    soft([0.36, 0.17, 0.52], [0, 0.085, 0], 'plastic.blue', 0.04), decor(soft([0.35, 0.18, 0.51], [0, 0.25, 0], 'paint.white', 0.05)),
    ...[-0.1, -0.05, 0, 0.05, 0.1].map((x) => decor(rod(0.007, 0.2, [x, 0.18, 0.262], 'chrome'))),
    decor(box([0.05, 0.02, 0.2], [0, 0.365, 0], 'plastic.black')),
    { ...box([0.35, 0.17, 0.5], [0, 0.25, 0], 'paint.white'), hidden: true },
  ]),
  piece('poster.care', 'Poster about cats', [
    decor(box([0.62, 0.86, 0.015], [0, 0, 0.008], 'paint.white')), sign(0.54, 0.74, [0, 0, 0.018], 'A HAPPY CAT\n\nEats\nDrinks\nNaps\nLands softly\nAvoids glass', '#22573c'),
  ], [], { placement: WALL }),
  piece('poster.paws', 'Poster of a paw', [
    decor(box([0.62, 0.62, 0.015], [0, 0, 0.008], 'paint.teal')),
    decor({ shape: 'sphere', size: [0.24, 0.19, 0.012], at: [0, -0.08, 0.018], material: 'paint.white' }),
    ...[[-0.16, 0.05], [-0.06, 0.13], [0.06, 0.13], [0.16, 0.05]].map(([x, y]) => decor({ shape: 'sphere', size: [0.075, 0.1, 0.012], at: [x!, y!, 0.018], material: 'paint.white' })),
  ], [], { placement: WALL }),
  // Hangs over the pavement. It faces -Z, like the houses.
  piece('sign.clinic', 'Clinic sign', [
    decor(box([0.04, 0.04, 0.75], [0, 0.42, -0.37], 'paint.black')), decor(soft([0.06, 0.66, 0.6], [0, 0.05, -0.44], 'paint.white', 0.02)),
    ...[-1, 1].flatMap((s) => [decor(box([0.012, 0.13, 0.42], [s * 0.034, 0.05, -0.44], 'paint.green')), decor(box([0.012, 0.42, 0.13], [s * 0.034, 0.05, -0.44], 'paint.green'))]),
    decor(ball(0.05, [0, 0.42, -0.76], 'paint.black')),
  ], [], { placement: WALL }),
];
