import { TUNING } from '../src/config/tuning';
import { EventBus } from '../src/engine/EventBus';
import { NO_INTENT, type CatIntent } from '../src/player/CatController';
import type { ObjectDef } from '../src/scene/schema';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { sceneWith, setup } from './helpers';

/** A world with the cat's needs, items and actions running. */
export async function live(objects: ObjectDef[] | null, scene: unknown = sceneWith(objects ?? [])) {
  const base = await setup(scene);
  const events = new EventBus<LifeEvents>();
  const said: string[] = [];
  const broken: string[] = [];
  events.on('say', ({ text }) => said.push(text));
  events.on('item:broken', ({ id }) => broken.push(id));
  const { physics, world, cat } = base;
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  const go = (seconds: number, intent: Partial<CatIntent> = {}) => {
    for (let i = 0; i < Math.round(seconds / TUNING.step); i++) {
      world.beforeStep();
      if (life.action) cat.settle(TUNING.step, life.action.stand, life.action.heading);
      else cat.step(TUNING.step, { ...NO_INTENT, ...intent });
      physics.step();
      life.simulate(TUNING.step);
    }
  };
  const put = (x: number, y: number, z: number, heading = 0) => {
    cat.teleport(x, y, z, heading);
    go(0.3);
  };
  put(0, 0.02, 0);
  return { ...base, life, go, put, said, broken };
}
