import type { Condition, Need } from './life';

export interface ItemDef {
  name: string;
  description: string;
  /** Small items fit in the collar pouch; big ones only in the mouth. */
  size: 'small' | 'big';
  /** Belongs in a bin. */
  rubbish?: boolean;
  use?: {
    label: string;
    needs?: Partial<Record<Need, number>>;
    condition?: Condition;
    /** Goes around the neck instead of being used up. */
    wear?: boolean;
    /** Still there afterwards, like a toy. */
    keep?: boolean;
    message: string;
  };
}

/** What each carryable thing does. Keys are prefab ids. */
export const ITEMS: Record<string, ItemDef> = {
  treat: {
    name: 'Treat', size: 'small', description: 'Crunchy and fishy.',
    use: { label: 'Eat', needs: { food: 18, fun: 4 }, message: 'Crunch. Delicious.' },
  },
  catnip: {
    name: 'Catnip', size: 'small', description: 'Smells amazing. Might cause running.',
    use: { label: 'Sniff', needs: { fun: 25 }, condition: 'zoomies', message: 'ZOOM!' },
  },
  'toy-mouse': {
    name: 'Toy mouse', size: 'small', description: 'Never fights back.',
    use: { label: 'Chew', needs: { fun: 8 }, keep: true, message: 'Got it. Again.' },
  },
  feather: {
    name: 'Feather', size: 'small', description: 'Somewhere, a bird is missing this.',
    use: { label: 'Chew', needs: { fun: 5 }, keep: true, message: 'It tickles.' },
  },
  pastry: {
    name: 'Bit of croissant', size: 'small', description: 'Buttery. Someone at the cafe likes you.',
    use: { label: 'Eat', needs: { food: 24, fun: 5 }, message: 'Flaky, buttery, gone.' },
  },
  bun: {
    name: 'Bread roll', size: 'small', description: 'Still warm. Nobody saw you, except the dog.',
    use: { label: 'Eat', needs: { food: 30, fun: 6 }, message: 'Warm, soft and stolen. The best kind.' },
  },
  baguette: {
    name: 'Baguette', size: 'big', description: 'Longer than you are. Worth the trouble.',
    use: { label: 'Eat', needs: { food: 60, fun: 8 }, message: 'Crumbs everywhere. You are very proud.' },
  },
  sardine: {
    name: 'Sardine', size: 'small', description: 'The best thing in the whole world.',
    use: { label: 'Eat', needs: { food: 40, fun: 10 }, message: 'Fish! Real fish!' },
  },
  flower: {
    name: 'Flower', size: 'small', description: 'Smells of the park. People seem to like these.',
    use: { label: 'Chew', needs: { fun: 3 }, keep: true, message: 'Not food. You checked.' },
  },
  bookmark: { name: 'Ribbon bookmark', size: 'small', description: 'It fell out of a book. A person may miss it.' },
  button: { name: 'Shiny button', size: 'small', description: 'It shines, so it is yours.' },
  'collar.red': {
    name: 'Red collar', size: 'small', description: 'Very smart.',
    use: { label: 'Wear', wear: true, message: 'Looking good in red.' },
  },
  'collar.blue': {
    name: 'Blue collar', size: 'small', description: 'Very elegant.',
    use: { label: 'Wear', wear: true, message: 'Looking good in blue.' },
  },
  'rubbish.can': { name: 'Empty can', size: 'small', rubbish: true, description: 'Somebody missed the bin. It smells of nothing good.' },
  'rubbish.cup': { name: 'Paper cup', size: 'big', rubbish: true, description: 'Coffee was in it. It belongs in a bin.' },
  'rubbish.paper': { name: 'Crumpled paper', size: 'small', rubbish: true, description: 'It rustles. People like it better in a bin.' },
  'rubbish.peel': { name: 'Banana peel', size: 'small', rubbish: true, description: 'People slip on these. Better in a bin.' },
  sock: { name: 'Sock', size: 'big', description: 'Warm, and it smells of your human.' },
  duck: { name: 'Rubber duck', size: 'big', description: 'Stares at you. Does not blink.' },
  'ball.yarn': { name: 'Yarn ball', size: 'big', description: 'Rolls away when you least expect it.' },
};
