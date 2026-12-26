import { TUNING } from '../src/config/tuning';
import { EventBus } from '../src/engine/EventBus';
import { Dogs } from '../src/npc/Dogs';
import { NO_INTENT, type CatIntent } from '../src/player/CatController';
import type { SceneFile } from '../src/scene/schema';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { loadScene } from '../src/content';
import { sceneWith, setup } from './helpers';

const town = await loadScene('home');
const place = town.areas!.find((a) => a.id === 'bakery-yard')!;
const lawn = { id: 'lawn', type: 'slab' as const, area: [20, -45, 65, 10] as [number, number, number, number], top: 0, material: 'grass' };

/** Only the old bakery's yard, with the dog in it. */
export const yardScene = (): SceneFile => ({ ...sceneWith(place.objects, [lawn, ...place.structures.filter((s) => s.type !== 'grass')]), dogs: town.dogs!, doors: town.doors!.filter((d) => d.to === 'bakery') });
export const DOOR = town.doors!.find((d) => d.to === 'bakery')!;
export const [GATE_X, GATE_Z] = [39.4, -11.5];

/** One cat and the dog. */
export async function yard(scene: SceneFile = yardScene()) {
  const base = await setup(scene);
  const { physics, world, cat } = base;
  const events = new EventBus<LifeEvents>();
  const heard: string[] = [];
  events.on('say', ({ text }) => heard.push(text));
  let bites = 0;
  events.on('cat:hurt', () => bites++);
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  const dogs = new Dogs(physics, world, cat, life, events);
  const dog = dogs.list[0]!;
  const step = (intent: Partial<CatIntent> = {}) => {
    world.beforeStep();
    if (life.action) cat.settle(TUNING.step, life.action.stand, life.action.heading);
    else {
      dogs.makeRoom();
      cat.step(TUNING.step, { ...NO_INTENT, ...(life.faint ? {} : intent) });
    }
    physics.step();
    life.simulate(TUNING.step);
    dogs.simulate(TUNING.step);
  };
  const wait = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / TUNING.step); i++) { step(); each?.(); }
  };
  const put = (x: number, z: number, y = 0.05) => {
    cat.teleport(x, y, z, Math.PI);
    step();
  };
  /** Which way to a point, as fast as told. */
  const toward = (x: number, z: number, how: Partial<CatIntent> = { run: true }): Partial<CatIntent> => {
    const [dx, dz] = [x - cat.feet.x, z - cat.feet.z];
    const far = Math.hypot(dx, dz) || 1;
    return { moveX: dx / far, moveZ: dz / far, ...how };
  };
  const inside = () => world.doorAt(cat.feet.x, cat.feet.y, cat.feet.z)?.id === DOOR.id;
  return { ...base, life, dogs, dog, step, wait, put, toward, inside, events, heard, bites: () => bites };
}
