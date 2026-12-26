/** How the cars drive. Lengths in metres, speeds in metres per second. */
export const DRIVE = {
  /** About 28 km/h: it is a street with children, bakers and cats. */
  speed: 7.8,
  accel: 2.1,
  /** What a driver likes to do, and what the brakes can do. */
  brake: 3.4, hard: 8.5,
  /** Sideways pull in a bend. */
  bend: 2.2,
  /** Room left before whatever is in the way. */
  gap: 1.3,
  /** How far ahead a driver thinks: where someone on foot, or another car, will be. */
  foresee: { person: 2.2, cat: 1.4, car: 6 },
  /** Seconds between two looks. */
  look: 0.1,
  /** A cat in the road, away from a crossing, is seen this late. The driver hoots and brakes, but not enough. */
  cat: { seen: 11, brake: 2.6, slowest: 3.6, hoot: 3.5 },
  /** Slower than this a car only nudges. */
  harmless: 1.4,
  /** Seconds until the next trip, by day and by night. */
  wait: { day: [2, 11], night: [14, 50] },
  /** The cat is thrown aside: along with the car, sideways and up. */
  throw: { along: 0.35, aside: 2.4, up: 2.7 },
} as const;

export interface CarLook {
  /** Half the width without mirrors, half the length, and heights of the bonnet and the roof. */
  half: readonly [number, number];
  bonnet: number;
  roof: number;
  /** Where the windscreen starts, forward from the middle. */
  screen: number;
  /** Radius of the wheels. */
  wheel: number;
  /** Headlights and rear lights: sideways, up, forward. */
  front: readonly [number, number, number];
  rear: readonly [number, number, number];
}

/** One for every file in public/assets/cars. */
export const CAR_LOOKS: Record<string, CarLook> = {
  red: { half: [0.82, 1.83], bonnet: 0.95, roof: 1.48, screen: 0.8, wheel: 0.295, front: [0.6, 0.72, 1.67], rear: [0.66, 0.76, -1.72] },
  taxi: { half: [0.9, 2.22], bonnet: 1.25, roof: 1.93, screen: 1.05, wheel: 0.365, front: [0.6, 0.92, 2.1], rear: [0.66, 0.5, -2.05] },
  van: { half: [0.88, 1.83], bonnet: 1.05, roof: 1.8, screen: 0.95, wheel: 0.312, front: [0.62, 0.88, 1.6], rear: [0.76, 0.98, -1.7] },
  wine: { half: [0.9, 1.97], bonnet: 0.92, roof: 1.5, screen: 0.95, wheel: 0.322, front: [0.65, 0.69, 1.68], rear: [0.68, 0.94, -1.82] },
  blue: { half: [0.88, 1.97], bonnet: 0.98, roof: 1.52, screen: 0.95, wheel: 0.325, front: [0.65, 0.76, 1.68], rear: [0.7, 0.88, -1.72] },
  delivery: { half: [0.95, 1.87], bonnet: 1.15, roof: 2.3, screen: 1.1, wheel: 0.292, front: [0.68, 0.8, 1.72], rear: [0.8, 0.7, -1.86] },
};

export const CAR_LINES = {
  first: 'Cars! They stop for cats on a zebra crossing. Anywhere else, look out.',
  hit: 'A car hit you!',
  relaxed: 'That was close! The car just missed you.',
};
