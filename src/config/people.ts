/** Everything about how people treat the cat. */
export interface Personality {
  name: string;
  /** File in public/assets/people, without the extension. */
  look: string;
  /** Which set of movements fits the body. */
  body: 'f' | 'm';
  about: string;
  /** Item ids that make very good presents. */
  likes: string[];
  /** Item handed to a cat they have grown fond of. */
  gives?: string;
  /** Works here: does not want cats on the counter. */
  staff?: boolean;
  /** Looks after cats that fainted. */
  vet?: boolean;
}

export const PEOPLE: Record<string, Personality> = {
  theo: { name: 'Theo', look: 'male_adult_08', body: 'm', about: 'Runs Café Minou', likes: ['toy-mouse', 'button'], gives: 'sardine', staff: true },
  ines: { name: 'Ines', look: 'female_adult_05', body: 'f', about: 'Reads by the window', likes: ['bookmark', 'flower'], gives: 'pastry' },
  walter: { name: 'Walter', look: 'male_adult_13', body: 'm', about: 'Has the sofa every morning', likes: ['ball.yarn', 'sock'], gives: 'pastry' },
  claire: { name: 'Claire', look: 'female_adult_15', body: 'f', about: 'Meets Marcus for coffee', likes: ['flower', 'feather'], gives: 'pastry' },
  marcus: { name: 'Marcus', look: 'male_adult_12', body: 'm', about: 'Meets Claire for coffee', likes: ['duck', 'button'], gives: 'treat' },
  nadia: { name: 'Nadia', look: 'female_adult_07', body: 'f', about: 'Loves the sunny terrace', likes: ['feather', 'flower'], gives: 'treat' },
  edgar: { name: 'Edgar', look: 'male_adult_03', body: 'm', about: 'Takes his coffee outside', likes: ['bookmark', 'button'], gives: 'pastry' },
  rosa: { name: 'Rosa', look: 'chef_female_01', body: 'f', about: 'Bakes the croissants', likes: ['flower', 'toy-mouse'], gives: 'pastry' },
  sam: { name: 'Sam', look: 'delivery_male_01', body: 'm', about: 'Sells fruit and vegetables', likes: ['catnip', 'sock'], gives: 'sardine' },
  joe: { name: 'Joe', look: 'gardener_male_01', body: 'm', about: 'Looks after the park', likes: ['flower', 'feather'], gives: 'catnip' },
  lena: { name: 'Lena', look: 'female_adult_17', body: 'f', about: 'Out for a walk', likes: ['toy-mouse', 'feather'], gives: 'treat' },
  milo: { name: 'Milo', look: 'male_adult_06', body: 'm', about: 'Always walking somewhere', likes: ['ball.yarn', 'duck'], gives: 'sardine' },
  greta: { name: 'Greta', look: 'female_adult_04', body: 'f', about: 'Rests on the park bench', likes: ['flower', 'sock'], gives: 'treat' },
  vera: { name: 'Dr. Vera', look: 'medical_female_01', body: 'f', about: 'The vet', likes: ['flower', 'button'], gives: 'treat', vet: true },
  bruno: { name: 'Bruno', look: 'male_adult_14', body: 'm', about: 'Bakes bread at the Old Oven', likes: ['toy-mouse', 'flower'], gives: 'bun', staff: true },
  finn: { name: 'Finn', look: 'medical_male_01', body: 'm', about: 'Nurse at the pet clinic', likes: ['toy-mouse', 'ball.yarn'], gives: 'treat' },
};

export const FRIENDSHIP = {
  /** Per second of being stroked, and of sleeping in a lap. */
  stroke: 2.2,
  lap: 1.4,
  gift: { liked: 28, other: 8, rubbish: 3 },
  /** Rubbish put in a bin: for those who see it, and for everybody else, who hears of it. */
  tidy: { seen: 10, heard: 1 },
  /** The cat relieves itself beside someone: on the bare floor, or where cats do. */
  pee: { floor: -10, garden: -4 },
  /** Seconds for which nobody feeds a cat that has upset them. */
  upset: 60,
  meow: 1,
  swat: -6,
  crash: -5,
  counter: -1,
  /**
   * From `from` on people share food, and the fonder they are the more likely it is and the sooner
   * they do it again. Someone who does not feel like it now may do so `again` seconds later.
   */
  shares: { from: 12, full: 70, chance: [0.35, 1], every: [90, 35], again: 10 },
  levels: [
    { from: 0, name: 'Has seen you' },
    { from: 8, name: 'Likes you' },
    { from: 35, name: 'Friend' },
    { from: 75, name: 'Best friend' },
  ],
} as const;

/**
 * Where the cat stands to be stroked: x and z from the person (their left is +x, ahead is +z)
 * and whether it stands across their view or along it. Clear of knees and feet, and under a hand. Best ones first.
 */
export type PetSpot = [x: number, z: number, way: 'across' | 'along'];
export const PET_SPOTS: Record<'crouchF' | 'crouchM' | 'sitF' | 'sitM' | 'table', PetSpot[]> = {
  crouchF: [[0, 0.5, 'across']],
  crouchM: [[-0.25, 0.52, 'across']], // the left foot is out in front
  sitM: [[0.36, 0.6, 'along'], [-0.36, 0.6, 'along'], [0.44, 0.12, 'along'], [-0.44, 0.12, 'along']], // knees apart
  sitF: [[0.27, 0.52, 'along'], [-0.27, 0.52, 'along'], [0.42, 0.12, 'along'], [-0.42, 0.12, 'along'], [0.52, 0.46, 'across'], [-0.52, 0.46, 'across']],
  table: [[0.34, 0.12, 'along'], [-0.34, 0.12, 'along'], [0.42, 0.08, 'along'], [-0.42, 0.08, 'along'], [0.52, 0.48, 'across'], [-0.52, 0.48, 'across']],
};

export const SENSES = {
  /** How near the cat must be for people to look at it, hear it, and mind a crash. */
  see: 3.6, hear: 4.5, crash: 7, tidy: 8, pee: { floor: 3.5, garden: 2.2 },
  /** Walkers stop when the cat is this close in front of them. */
  yield: 0.95,
} as const;

export const LINES = {
  hello: ['Oh, hello you!', 'Well, look who it is.', 'Hello, little one.', 'What a handsome cat!'],
  friend: ['There you are!', 'My favourite cat!', 'I was hoping you would come by.', 'Hello again, my friend.'],
  stroke: ['So soft...', 'Who is a good cat?', 'You like that, don\'t you?', 'What a lovely purr.', 'There, there.'],
  lap: ['Oh! Well, I am not moving now.', 'Make yourself comfortable.', 'My legs will fall asleep before you do.'],
  liked: ['For me? I love it!', 'Oh, this is perfect. Thank you!', 'You remembered! Clever cat.'],
  other: ['For me? How... thoughtful.', 'Ah. Thank you, I think.', 'You brought me something!'],
  swat: ['Ouch!', 'Hey! Claws!', 'What was that for?'],
  crash: ['Oh no!', 'What was that?!', 'Careful, puss!', 'That was a good one, too.'],
  rubbish: ['Oh. Is that... for me? I will find a bin.', 'Thank you, I suppose. Into the bin with it.'],
  tidy: ['Did that cat just tidy up?', 'What a clever, clean cat!', 'Well done, puss! If only people did that.', 'I have never seen a cat do that!'],
  peeFloor: ['Ugh! Not right next to me!', 'Oh no, no, no! Bad cat!', 'Eww! Really? Here?'],
  peeGarden: ['Do you mind? I am standing here.', 'Could you not do that next to me?', 'Oh! I will look the other way, then.'],
  counter: ['Down you get, please.', 'Not on the counter!', 'Paws off, you.'],
  share: ['Here, a little something for you.', 'Do not tell anyone.', 'Go on, it is yours.'],
  seat: ['Is that my seat, puss?', 'Budge up, little one.', 'I see. It is your chair now.'],
  patient: ['Welcome back, little one. Easy now.', 'There you are. You gave us a fright!', 'Good, you are awake. Rest a little longer.'],
  yield: ['After you.', 'Excuse me, puss.', 'Oh! Nearly stepped on you.'],
} as const;
/** What people say to a cat they meet at this hour. */
export function greetings(hour: number): string[] {
  if (hour < 5 || hour >= 21.5) return ['Out this late, puss?', 'Can you not sleep either?', 'Mind the dark, little one.'];
  if (hour < 11) return ['Good morning, puss.', 'Up early, are you?', 'Have you had breakfast?'];
  if (hour < 14) return ['Lunchtime, puss.', 'Too warm to run about, is it not?'];
  if (hour < 18) return ['Good afternoon, puss.', 'Lazy afternoon?'];
  return ['Good evening, puss.', 'What a lovely evening.', 'Time to go home soon.'];
}
/** How likely someone this fond shares food when the cat is near, and the seconds until the next time. */
export function sharing(friendship: number): { chance: number; every: number } {
  const { from, full, chance, every } = FRIENDSHIP.shares;
  if (friendship < from) return { chance: 0, every: every[0] };
  const t = Math.min(1, (friendship - from) / (full - from));
  return { chance: chance[0] + (chance[1] - chance[0]) * t, every: every[0] + (every[1] - every[0]) * t };
}
export type LineKind = keyof typeof LINES;
