import type { PartDef, Prefab } from '../../scene/schema';

const box = (size: PartDef['size'], at: PartDef['at'], material: string): PartDef => ({
  shape: 'box', size, at, material,
});

/** Four legs inset from the corners of a w x d top. */
const legs = (w: number, d: number, height: number, thick: number, material: string): PartDef[] =>
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) =>
    box([thick, height, thick], [sx! * (w / 2 - thick), height / 2, sz! * (d / 2 - thick)], material));

const floor = { surface: 'floor', snap: 0.05 } as const;

export const furniture: Prefab[] = [
  {
    id: 'table.dining', name: 'Dining table', category: 'furniture', body: 'fixed', placement: floor,
    parts: [box([1.5, 0.04, 0.85], [0, 0.72, 0], 'wood.oak'), ...legs(1.5, 0.85, 0.7, 0.06, 'wood.oak')],
  },
  {
    id: 'chair.dining', name: 'Dining chair', category: 'furniture', body: 'fixed', placement: floor,
    parts: [
      box([0.42, 0.04, 0.42], [0, 0.45, 0], 'wood.dark'),
      box([0.42, 0.45, 0.03], [0, 0.695, -0.195], 'wood.dark'),
      ...legs(0.42, 0.42, 0.43, 0.035, 'wood.dark'),
    ],
  },
  {
    // The 0.22 m gap underneath only fits a sneaking cat.
    id: 'sofa.two-seat', name: 'Sofa', category: 'furniture', body: 'fixed', placement: floor,
    parts: [
      box([1.9, 0.2, 0.85], [0, 0.32, 0], 'fabric.blue'),
      box([1.9, 0.42, 0.2], [0, 0.63, -0.325], 'fabric.blue'),
      box([0.18, 0.2, 0.65], [-0.86, 0.52, 0.1], 'fabric.blue'),
      box([0.18, 0.2, 0.65], [0.86, 0.52, 0.1], 'fabric.blue'),
      ...legs(1.9, 0.85, 0.22, 0.05, 'wood.dark'),
    ],
  },
  {
    id: 'counter.kitchen', name: 'Kitchen counter', category: 'kitchen', body: 'fixed', placement: floor,
    parts: [box([2, 0.86, 0.6], [0, 0.43, 0], 'ceramic'), box([2.02, 0.04, 0.63], [0, 0.88, 0], 'stone')],
  },
  {
    id: 'fridge', name: 'Fridge', category: 'kitchen', body: 'fixed', placement: floor,
    parts: [
      box([0.7, 1.8, 0.65], [0, 0.9, 0], 'steel'),
      { ...box([0.03, 0.5, 0.03], [-0.28, 1.2, 0.35], 'ceramic'), solid: false },
    ],
  },
  {
    id: 'shelf.wall', name: 'Wall shelf', category: 'furniture', body: 'fixed',
    placement: { surface: 'wall', snap: 0.05 },
    parts: [box([0.7, 0.04, 0.3], [0, -0.02, 0], 'wood.oak')],
  },
  {
    id: 'rug.round', name: 'Round rug', category: 'decor', body: 'fixed', placement: floor,
    parts: [{ shape: 'cylinder', size: [1.8, 0.012, 1.8], at: [0, 0.006, 0], material: 'fabric.red', solid: false }],
  },
  {
    id: 'block.step', name: 'Low step', category: 'blocks', body: 'fixed', placement: floor,
    parts: [box([0.8, 0.1, 0.4], [0, 0.05, 0], 'wood.oak')],
  },
  {
    id: 'crate.small', name: 'Small crate', category: 'blocks', body: 'fixed', placement: floor,
    parts: [box([0.45, 0.45, 0.45], [0, 0.225, 0], 'wood.fence')],
  },
  {
    id: 'crate.large', name: 'Large crate', category: 'blocks', body: 'fixed', placement: floor,
    parts: [box([0.8, 0.8, 0.8], [0, 0.4, 0], 'wood.fence')],
  },
];
