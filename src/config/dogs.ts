/** Everything about how a guard dog behaves. Units: metres, seconds, radians. */
export const DOG = {
  speed: { run: 6.1, trot: 2.4 },
  accel: 13,
  brake: 15,
  /** It turns fast on the spot, but badly at full speed: that is how a cat gets away. */
  turn: { slow: 6.5, fast: 2.3 },
  /** Lengths from the middle of the dog. */
  collar: 0.36, nose: 0.62, rump: 0.36,
  radius: 0.17,

  /** How near a cat is noticed that runs, walks, sneaks or keeps still. Asleep it only hears: sneaking past works then. */
  notice: {
    awake: { run: 9.5, walk: 7, sneak: 4.6, still: 3.4 },
    asleep: { run: 8, walk: 5, sneak: 0.95, still: 0.7 },
    meow: 9,
  },
  /** Seconds of noticing until it is sure, then of getting up before the chase, awake or from sleep. */
  sure: 0.16, rise: { awake: 0.28, asleep: 0.6 },
  /** It runs to where the cat will be in so many seconds, at most: it cannot foresee a sudden turn. */
  foresee: 0.55,
  /** It cares for cats up to this far beyond its chain, and forgets them after so many seconds. */
  cares: 3, forgets: 3.2,
  /** Another cat has to be this much nearer before the dog turns to it. */
  loyal: 0.35,
  /** Seconds it sticks with a cat at least. */
  stick: 0.35,

  bite: {
    /** From the middle of the dog to the middle of the cat, and how directly it must face it. */
    reach: 0.96, angle: 0.5,
    /** Cats higher than this above the dog's feet are safe. */
    height: 0.5,
    damage: 24,
    /** Seconds before it can bite again: time for the cat to get away. Shorter if it missed. */
    pause: 2, missed: 0.6,
    /** Seconds until its jaws begin to close, and until they are shut. */
    snap: 0.06, shut: 0.22,
  },
  /** Cats are kept out of its body: half the length of its back, and the distance to that line. */
  body: { half: 0.62, apart: 0.27, height: 0.55 },
  /** Seconds between two barks. */
  bark: 0.62,
  /** Seconds it lies awake before it dozes off, and the other way round. */
  awake: 24, asleep: 40,
} as const;

/** What the player reads. */
export const DOG_LINES = {
  first: 'A guard dog, on a chain. It can only go as far as that reaches.',
  bitten: 'Ouch! The dog bit you!',
  relaxed: 'The dog nips at your tail. It only wants to play.',
};
