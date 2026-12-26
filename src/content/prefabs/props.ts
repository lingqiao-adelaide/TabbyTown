import type { Prefab } from '../../scene/schema';

const any = { surface: 'any', snap: 0.01 } as const;

export const props: Prefab[] = [
  {
    id: 'cup', name: 'Cup', category: 'props', body: 'dynamic', mass: 0.25, placement: any,
    parts: [{ shape: 'cylinder', size: [0.08, 0.1, 0.08], at: [0, 0.05, 0], material: 'ceramic' }],
    components: [{ type: 'breakable' }],
  },
  {
    id: 'ball.yarn', name: 'Yarn ball', category: 'props', body: 'dynamic', mass: 0.12, placement: any,
    parts: [{ shape: 'sphere', size: [0.14, 0.14, 0.14], at: [0, 0.07, 0], material: 'fabric.red' }],
    components: [{ type: 'carryable' }],
  },
  {
    id: 'box.cardboard', name: 'Cardboard box', category: 'props', body: 'dynamic', mass: 0.6, placement: any,
    parts: [{ shape: 'box', size: [0.32, 0.24, 0.32], at: [0, 0.12, 0], material: 'cardboard' }],
  },
];
