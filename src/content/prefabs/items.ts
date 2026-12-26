import type { PartDef, Prefab, Vec3Tuple } from '../../scene/schema';

const any = { surface: 'any', snap: 0.01 } as const;
const part = (shape: PartDef['shape'], size: Vec3Tuple, at: Vec3Tuple, material: string, extra: Partial<PartDef> = {}): PartDef =>
  ({ shape, size, at, material, ...extra });
const ghost = { solid: false } as const;
const carry = { type: 'carryable' };
/** `carry: false` for things too big or too sharp for a cat's mouth. */
const item = (id: string, name: string, mass: number, parts: PartDef[], components: Prefab['components'] = [], { carry: canCarry = true, ...extra }: Partial<Prefab> & { carry?: boolean } = {}): Prefab => ({
  id, name, category: 'items', body: 'dynamic', mass, placement: any, parts, components: [...(canCarry ? [carry] : []), ...components], ...extra,
});
const ring = (material: string): PartDef[] => [
  part('lathe', [0.09, 0.014, 0.09], [0, 0.007, 0], material, { profile: [[0.041, 0], [0.045, 0], [0.045, 0.014], [0.041, 0.014], [0.041, 0]] }),
  part('sphere', [0.014, 0.014, 0.014], [0, 0.007, 0.05], 'gold', ghost),
];

/** Small things the cat can carry. What each one does is in config/items.ts. */
export const items: Prefab[] = [
  item('toy-mouse', 'Toy mouse', 0.04, [
    part('sphere', [0.045, 0.036, 0.08], [0, 0.018, 0], 'fur.grey'),
    part('sphere', [0.018, 0.02, 0.006], [-0.015, 0.036, 0.022], 'fabric.red', ghost),
    part('sphere', [0.018, 0.02, 0.006], [0.015, 0.036, 0.022], 'fabric.red', ghost),
    part('cylinder', [0.004, 0.08, 0.004], [0, 0.012, -0.075], 'fabric.red', { ...ghost, turn: [90, 0, 0] }),
  ]),
  item('sock', 'Sock', 0.05, [
    part('rounded', [0.06, 0.022, 0.13], [0, 0.012, 0], 'fabric.duvet', { radius: 0.011 }),
    part('rounded', [0.06, 0.022, 0.09], [0.028, 0.012, 0.075], 'fabric.white', { radius: 0.011, turn: [0, 70, 0] }),
  ]),
  item('treat', 'Treat', 0.02, [part('rounded', [0.03, 0.014, 0.022], [0, 0.007, 0], 'kibble', { radius: 0.006 })]),
  item('catnip', 'Catnip', 0.02, [
    part('rounded', [0.02, 0.005, 0.1], [0, 0.003, 0], 'leaf', { radius: 0.002 }),
    ...[-0.03, -0.01, 0.01, 0.03].map((z, i) => part('sphere', [0.034, 0.004, 0.018], [(i % 2 ? 1 : -1) * 0.016, 0.008, z], 'leaf', { ...ghost, turn: [0, i % 2 ? 30 : -30, 8] })),
  ]),
  item('feather', 'Feather', 0.01, [
    part('sphere', [0.026, 0.004, 0.12], [0, 0.004, 0], 'fabric.white'),
    part('cylinder', [0.003, 0.06, 0.003], [0, 0.004, -0.075], 'ceramic', { ...ghost, turn: [90, 0, 0] }),
  ]),
  item('pastry', 'Bit of croissant', 0.03, [part('sphere', [0.07, 0.03, 0.04], [0, 0.015, 0], 'pastry')]),
  item('bun', 'Bread roll', 0.05, [part('sphere', [0.075, 0.05, 0.062], [0, 0.024, 0], 'crust'), part('box', [0.045, 0.004, 0.006], [0, 0.048, 0], 'dough', { ...ghost, turn: [0, 20, 0] })]),
  item('baguette', 'Baguette', 0.2, [
    part('sphere', [0.42, 0.05, 0.06], [0, 0.025, 0], 'crust'),
    ...[-0.12, -0.06, 0, 0.06, 0.12].map((x) => part('box', [0.045, 0.004, 0.008], [x, 0.047, 0], 'dough', { ...ghost, turn: [0, 35, 0] })),
  ]),
  item('sardine', 'Sardine', 0.05, [
    part('sphere', [0.028, 0.034, 0.13], [0, 0.017, 0], 'skin.fish'),
    part('box', [0.004, 0.04, 0.03], [0, 0.018, -0.07], 'skin.fish', ghost), part('sphere', [0.03, 0.006, 0.006], [0, 0.022, 0.045], 'plastic.black', ghost),
  ]),
  item('flower', 'Flower', 0.02, [
    part('box', [0.012, 0.005, 0.14], [0, 0.003, -0.03], 'leaf'),
    ...[0, 72, 144, 216, 288].map((a) => part('sphere', [0.026, 0.008, 0.02], [Math.cos((a * Math.PI) / 180) * 0.016, 0.012, 0.045 + Math.sin((a * Math.PI) / 180) * 0.016], 'fabric.white', { ...ghost, turn: [0, -a, 0] })),
    part('sphere', [0.014, 0.012, 0.014], [0, 0.014, 0.045], 'gold', ghost),
  ]),
  item('bookmark', 'Ribbon bookmark', 0.01, [part('box', [0.02, 0.004, 0.13], [0, 0.002, 0], 'paint.wine'), part('sphere', [0.014, 0.014, 0.014], [0, 0.006, 0.068], 'gold', ghost)]),
  item('button', 'Shiny button', 0.01, [part('cylinder', [0.026, 0.005, 0.026], [0, 0.0025, 0], 'gold')]),
  item('rubbish.can', 'Empty can', 0.03, [
    part('cylinder', [0.06, 0.1, 0.06], [0, 0.03, 0], 'paint.red', { turn: [90, 0, 0] }), part('cylinder', [0.061, 0.022, 0.061], [0, 0.03, 0.008], 'paint.white', { ...ghost, turn: [90, 0, 0] }),
    ...[-0.053, 0.053].map((z) => part('cylinder', [0.05, 0.008, 0.05], [0, 0.03, z], 'steel', { ...ghost, turn: [90, 0, 0] })),
  ]),
  item('rubbish.cup', 'Paper cup', 0.02, [
    part('lathe', [0.084, 0.11, 0.084], [0, 0.042, 0], 'paper', { turn: [90, 0, 0], profile: [[0, 0], [0.029, 0], [0.04, 0.11], [0.042, 0.11], [0.042, 0.106], [0.031, 0.003], [0, 0.003]] }),
    part('lathe', [0.079, 0.045, 0.079], [0, 0.042, -0.002], 'cardboard', { ...ghost, turn: [90, 0, 0], profile: [[0.0335, 0], [0.0385, 0.045]] }),
  ]),
  item('rubbish.paper', 'Crumpled paper', 0.01, [
    part('sphere', [0.07, 0.052, 0.062], [0, 0.026, 0], 'paper'),
    ...[[0.018, 0.034, 0.012, 20], [-0.02, 0.026, 0.01, 60], [0.004, 0.03, -0.02, 110], [-0.008, 0.04, 0.002, 160]].map(([x, y, z, a]) => part('box', [0.036, 0.026, 0.034], [x!, y!, z!], 'paper', { ...ghost, turn: [a!, a! * 2, a! / 2] })),
  ]),
  item('rubbish.peel', 'Banana peel', 0.02, [
    part('sphere', [0.03, 0.024, 0.03], [0, 0.018, 0], 'peel'), part('cylinder', [0.008, 0.024, 0.008], [0, 0.036, 0], 'wood.dark', { ...ghost, turn: [18, 0, 0] }),
    ...[10, 100, 185, 280].map((a, i) => part('sphere', [0.026, 0.009, 0.1 - (i % 2) * 0.015], [Math.sin((a * Math.PI) / 180) * 0.05, 0.007, Math.cos((a * Math.PI) / 180) * 0.05], 'peel', { ...ghost, turn: [8, a, 0] })),
  ]),
  item('collar.red', 'Red collar', 0.03, ring('fabric.red')),
  item('collar.blue', 'Blue collar', 0.03, ring('plastic.blue')),
  item('duck', 'Rubber duck', 0.12, [part('sphere', [0.1, 0.09, 0.13], [0, 0.05, 0], 'gold')], [], { model: { file: 'rubber_duck_toy', scale: 0.45 } }),
  item('vase.slim', 'Slim vase', 0.7, [part('cylinder', [0.17, 0.4, 0.17], [0, 0.2, 0], 'ceramic')], [{ type: 'breakable' }], { model: { file: 'ceramic_vase_01' }, carry: false }),
  item('vase.round', 'Round vase', 0.8, [part('cylinder', [0.2, 0.31, 0.2], [0, 0.155, 0], 'ceramic')], [{ type: 'breakable' }], { model: { file: 'ceramic_vase_02' }, carry: false }),
  item('alarm-clock', 'Alarm clock', 0.35, [part('box', [0.13, 0.17, 0.05], [0, 0.085, 0.01], 'steel')], [], { model: { file: 'alarm_clock_01' }, carry: false }),
  item('kettle', 'Kettle', 1.2, [part('cylinder', [0.22, 0.2, 0.22], [0, 0.1, 0], 'steel')], [], { model: { file: 'vintage_electric_kettle', scale: 0.85 }, carry: false }),
  item('pot', 'Brass pot', 1.4, [part('cylinder', [0.24, 0.23, 0.24], [0, 0.115, 0], 'gold')], [], { model: { file: 'brass_pot_01', scale: 0.8 }, carry: false }),
  item('shard', 'Broken piece', 0.02, [part('box', [0.035, 0.005, 0.028], [0, 0.003, 0], 'ceramic', { turn: [0, 20, 6] })],
    [{ type: 'hazard', size: [0.16, 0.16], damage: 14, moving: true, line: 'Ouch! You cut your paw.' }], { carry: false }),
  {
    id: 'puddle', name: 'Puddle', category: 'effects', body: 'fixed', placement: any, parts: [part('cylinder', [0.34, 0.004, 0.26], [0, 0.003, 0], 'water.clear', ghost)],
  },
];
