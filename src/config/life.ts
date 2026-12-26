/** Numbers for the cat's needs and actions. Needs run from 0 to 100, where 100 is good. */
export const NEEDS = ['food', 'water', 'toilet', 'energy', 'fun'] as const;
export type Need = (typeof NEEDS)[number];

export const CONDITIONS = {
  wet: { name: 'Wet', seconds: 60, note: 'Soggy fur. It will dry.' },
  dirty: { name: 'Dirty', seconds: 240, note: 'Groom to get clean.' },
  cosy: { name: 'Cosy', seconds: 120, note: 'Fun lasts longer.' },
  zoomies: { name: 'Zoomies', seconds: 20, note: 'Runs faster!' },
  hurt: { name: 'Hurt', seconds: 45, note: 'Too sore to run. Sleeping helps.' },
  fright: { name: 'Frightened', seconds: 5, note: 'You can run, even when you are sore.' },
  mending: { name: 'Bandaged', seconds: 240, note: 'The vet patched you up. You heal faster.' },
} as const;
export type Condition = keyof typeof CONDITIONS;

/** What can wear a cat's health down until it faints. */
export type Harm = 'food' | 'water' | 'injury' | 'car' | 'deep';

/** Things that lie beside bins. */
export const RUBBISH = {
  /** How likely it is that a bin has some, each time it is looked at, and the seconds between: from, to. */
  chance: 0.5, every: [150, 420],
  /** No more than this many in a scene. */
  most: 8,
  /** Metres from the cat: far enough not to be seen appearing, near enough for the ground to be there. */
  unseen: 7, within: 40,
  /** How much fun it is to throw something away. */
  fun: 8,
} as const;

export const LIFE = {
  start: { food: 70, water: 65, toilet: 80, energy: 85, fun: 60 },
  /** Minutes from full to empty. */
  minutesToEmpty: { food: 10, water: 7, toilet: 8, energy: 12, fun: 9 },
  low: 25,
  runningEnergyFactor: 2.5,
  cosyFunFactor: 0.5,
  hungrySpeed: 0.8,
  zoomSpeed: 1.2,

  /** Restored per second while an action goes on. */
  eat: { food: 14, water: 0 },
  drink: { water: 22 },
  /** Toilet need lost for every point eaten or drunk. */
  digestion: 0.35,
  toiletRate: 38,
  toiletDig: 1.4,
  sleep: { energy: 9, thirstyFactor: 0.6, otherNeeds: 3, morningAfter: 6, lap: 45 },
  /** Once rested, a sleeping cat still sleeps until morning at night; needs then fall this much slower. */
  nightNeeds: 0.4,
  scratchFun: 9,
  groomTime: 4,
  /** Being stroked: how long it lasts. */
  pet: { fun: 5, seconds: 14 },

  health: {
    /** Seconds from healthy to fainting with nothing left to eat, or to drink. Both at once: twice as fast. */
    toFaint: 90,
    /** Seconds from fainting to healthy, for a cat that is neither hungry nor thirsty. */
    toHeal: 300,
    asleep: 3, mending: 2,
    /** Below this the world grows dim, and the cat slows down. */
    weak: 35,
    slow: 0.75,
    /** Landing faster than this (a drop of 2.3 m) hurts, by so much for every m/s more. */
    fall: { from: 9, each: 20 },
    /** Seconds between two injuries by the same kind of thing. */
    pause: 2.5,
  },
  /** In deep water: seconds a cat paddles before its strength is gone, and how deep it lies in the water then and before. */
  swim: { seconds: 1.7, depth: 0.2, under: 0.32 },
  /** After fainting: how the vet sends the cat home. */
  faint: { fade: 2.4, dizzy: 2.6, hours: 3, health: 70, needs: { food: 75, water: 80, toilet: 60, energy: 80, fun: 45 } },

  accident: { toilet: 70, fun: -15, puddleSeconds: 90 },
  explore: { fun: 10 },

  swat: { cooldown: 0.35, hitAt: 0.09, reach: 0.42, speed: 2.3, lift: 1.3, maxImpulse: 1.6, toyFun: 5 },
  breakSpeed: 2.4,
  breakFun: 14,
  shards: 6,
  /** How close the cat must be to use something. */
  reach: 0.34,
  pickUpReach: 0.42,
  refill: { distance: 1.6, emptyBelow: 12, delay: 3.5 },
  pouchSlots: 8,
} as const;

/** What the time of day does to a cat: lively at dawn and dusk, sleepy at noon and at night. */
export interface Part {
  from: number;
  name: string;
  /** How a cat feels now, for the status screen. */
  feeling: string;
  /** Said when this part of the day begins. */
  line?: string;
  /** How much faster than usual these needs fall. */
  pace: Partial<Record<Need, number>>;
  /** From 0, wide awake, to 1, nodding off. */
  sleepy: number;
  /** Starts with a burst of energy. */
  zoomies?: boolean;
}
export const PARTS: Part[] = [
  { from: 0, name: 'Night', feeling: 'You are sleepy.', pace: { energy: 2, food: 0.5, fun: 0.7 }, sleepy: 1 },
  { from: 5.5, name: 'Dawn', feeling: 'You feel lively. Breakfast is on your mind.', line: 'The birds are awake, and so are you!', pace: { energy: 0.6, food: 1.6 }, sleepy: 0, zoomies: true },
  { from: 9, name: 'Morning', feeling: 'You are curious.', pace: {}, sleepy: 0 },
  { from: 12, name: 'Midday', feeling: 'A nap in the sun would be nice.', line: 'The sun is high. A nap would be nice.', pace: { energy: 1.4, fun: 0.8 }, sleepy: 0.6 },
  { from: 15, name: 'Afternoon', feeling: 'You are curious.', pace: {}, sleepy: 0.15 },
  { from: 18, name: 'Evening', feeling: 'You feel lively. It is time for dinner.', line: 'Evening. Your whiskers tingle!', pace: { energy: 0.6, food: 1.6, fun: 1.3 }, sleepy: 0, zoomies: true },
  { from: 21.5, name: 'Night', feeling: 'You are sleepy.', line: 'It is late. Your warm bed is calling.', pace: { energy: 2, food: 0.5, fun: 0.7 }, sleepy: 1 },
];
export const partOf = (hour: number): Part => [...PARTS].reverse().find((p) => hour >= p.from) ?? PARTS[0]!;
export const isNight = (hour: number): boolean => hour >= 21.5 || hour < 5.5;
