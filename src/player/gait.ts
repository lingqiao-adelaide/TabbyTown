/** How a cat's legs move at one speed. Phases are fractions of a full stride. */
export interface Gait {
  /** Distance a paw travels backward while on the ground, in metres. */
  sweep: number;
  /** Share of the stride each paw spends on the ground. */
  duty: number;
  lift: number;
  bounce: number;
  /** How much the back curls and stretches, in radians. */
  flex: number;
  phase: { HL: number; HR: number; FL: number; FR: number };
}

const GAITS: [speed: number, gait: Gait][] = [
  // Four-beat walk, then diagonal trot, then bounding gallop.
  [0.7, { sweep: 0.13, duty: 0.62, lift: 0.024, bounce: 0.002, flex: 0.02, phase: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 } }],
  [1.8, { sweep: 0.19, duty: 0.5, lift: 0.034, bounce: 0.005, flex: 0.03, phase: { HL: 0, FL: 0.5, HR: 0.5, FR: 1 } }],
  [5.0, { sweep: 0.27, duty: 0.25, lift: 0.055, bounce: 0.018, flex: 0.3, phase: { HL: 0, FL: 0.5, HR: 0.12, FR: 0.62 } }],
];

/** `gaits` go from the slowest to the fastest; the cat's own unless said otherwise. */
export function gaitAt(speed: number, gaits: readonly [speed: number, gait: Gait][] = GAITS): Gait {
  const last = gaits.length - 1;
  let i = 0;
  while (i < last - 1 && speed > gaits[i + 1]![0]) i++;
  const [s0, a] = gaits[i]!;
  const [s1, b] = gaits[i + 1]!;
  const t = Math.min(1, Math.max(0, (speed - s0) / (s1 - s0)));
  const mix = (x: number, y: number) => x + (y - x) * t;
  return {
    sweep: mix(a.sweep, b.sweep), duty: mix(a.duty, b.duty), lift: mix(a.lift, b.lift),
    bounce: mix(a.bounce, b.bounce), flex: mix(a.flex, b.flex),
    phase: {
      HL: 0, HR: mix(a.phase.HR, b.phase.HR), FL: mix(a.phase.FL, b.phase.FL), FR: mix(a.phase.FR, b.phase.FR),
    },
  };
}

/** Strides per second that keep planted paws from sliding. */
export const strideRate = (gait: Gait, speed: number): number => (speed * gait.duty) / gait.sweep;

/** Paw position in its cycle: `z` ahead of rest, `y` above ground, `pitch` of the heel. */
export function pawAt(gait: Gait, cycle: number): { y: number; z: number; pitch: number } {
  const u = cycle - Math.floor(cycle);
  if (u < gait.duty) {
    const s = u / gait.duty;
    return { y: 0, z: gait.sweep * (0.5 - s), pitch: Math.max(0, s - 0.7) * 1.6 };
  }
  const s = (u - gait.duty) / (1 - gait.duty);
  const smooth = s * s * (3 - 2 * s);
  return {
    y: Math.sin(Math.PI * s) * gait.lift,
    z: gait.sweep * (smooth - 0.5),
    pitch: 0.48 * (1 - s) + Math.sin(Math.PI * s) * 0.5,
  };
}
