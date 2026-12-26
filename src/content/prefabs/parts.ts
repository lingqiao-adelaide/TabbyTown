import type { ComponentDef, PartDef, Vec3Tuple } from '../../scene/schema';

/** Short ways to write the shapes that prefabs are made of. */
export const box = (size: Vec3Tuple, at: Vec3Tuple, material: string): PartDef => ({ shape: 'box', size, at, material });
export const soft = (size: Vec3Tuple, at: Vec3Tuple, material: string, radius = 0.03): PartDef => ({ shape: 'rounded', size, at, material, radius });
export const rod = (d: number, h: number, at: Vec3Tuple, material: string, turn?: Vec3Tuple): PartDef => ({
  shape: 'cylinder', size: [d, h, d], at, material, ...(turn && { turn }),
});
export const ball = (d: number, at: Vec3Tuple, material: string): PartDef => ({ shape: 'sphere', size: [d, d, d], at, material });
/** Turned shape. `profile` is [radius, height] from its base, which sits at `at`. */
export const turned = (profile: [number, number][], at: Vec3Tuple, material: string): PartDef => {
  const width = Math.max(...profile.map(([r]) => r)) * 2;
  const height = Math.max(...profile.map(([, h]) => h));
  return { shape: 'lathe', size: [width, height, width], at: [at[0], at[1] + height / 2, at[2]], material, profile };
};
/** Words facing +Z. */
export const sign = (w: number, h: number, at: Vec3Tuple, text: string, ink: string, extra: Partial<PartDef> = {}): PartDef => ({
  shape: 'sign', size: [w, h, 0.001], at, material: 'paper', solid: false, text, ink, ...extra,
});
/** Something the cat passes through. */
export const decor = (part: PartDef): PartDef => ({ ...part, solid: false });
/** Water that springs up so high and falls back round itself. */
export const jet = (height: number, at: Vec3Tuple): PartDef => {
  const wide = height * 0.85;
  const profile: [number, number][] = [[0.03, 0], [0.05, 0.5], [0.09, 0.85], [0.22, 1], [0.45, 0.93], [0.7, 0.66], [0.9, 0.3], [1, 0]].map(([r, h]) => [r! * wide, h! * height]);
  return { ...decor(turned(profile, at, 'water.fall')) };
};
/** A round pool: the cat drinks at its edge, and falls in further on. Widths in metres. */
export const pool = (water: number, deep: number, level: number, bank = level): ComponentDef[] => [
  { type: 'drinkable', at: [0, bank, 0], size: [water, water], round: true },
  { type: 'deep', at: [0, level, 0], size: [deep, deep], shallows: water },
];
export const FLOOR = { surface: 'floor', snap: 0.05 } as const;
export const WALL = { surface: 'wall', snap: 0.05 } as const;
export const ANY = { surface: 'any', snap: 0.01 } as const;
