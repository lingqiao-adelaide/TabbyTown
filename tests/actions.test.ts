import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/config/tuning';
import { EventBus } from '../src/engine/EventBus';
import { People } from '../src/npc/People';
import { CatLife, type LifeEvents } from '../src/systems/CatLife';
import { RULES, nearestSpot } from '../src/systems/Interaction';
import { scenes } from './helpers';
import { watch } from './watch';

/** Does every action at every place that offers it, and looks at how the cat ends up. */
async function tryAll(types: string[], part = 0, parts = 1): Promise<string[]> {
  const { world, physics, cat, frame, busy, forget, worst } = await watch(scenes.home);
  const events = new EventBus<LifeEvents>();
  const life = new CatLife(physics, world, cat, { hold: () => {} }, events);
  new People(physics, world, cat, life, events);
  physics.step();
  const bad: string[] = [];
  const places = [...world.all()].filter((e) => e.components.some((c) => types.includes(c.type))).filter((_, i) => i % parts === part);
  for (const entity of places) {
    entity.interpolate(1);
    for (const component of entity.components) {
      const rule = RULES[component.type];
      if (!rule || !types.includes(component.type)) continue;
      // Come from whichever side is open.
      const middle = nearestSpot(entity, component, entity.root.localToWorld(entity.root.position.clone().set(...(component.at ?? [0, 0, 0]))));
      const away = rule.stand === 'on' ? 0 : component.type === 'friendly' ? 0.75 : 0.4;
      const heading = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4)
        .find((h) => away === 0 || life['fits'](middle.x - Math.sin(h) * away, entity.root.position.y, middle.z - Math.cos(h) * away, h));
      if (heading === undefined) continue; // out of reach here
      cat.teleport(middle.x - Math.sin(heading) * away, away ? entity.root.position.y : middle.y, middle.z - Math.cos(heading) * away, heading);
      const spot = nearestSpot(entity, component, cat.feet);
      for (const need of ['food', 'water', 'toilet', 'energy'] as const) life.status.needs[need] = 30;
      const target = { action: rule.action, entity, component, spot, score: 1 };
      if (rule.action === 'bin' || !life['usable'](target)) continue;
      life['begin'](rule.action, target);
      const { action } = life;
      if (!action) continue;
      busy.action = action.kind;
      busy.time = 0;
      for (let i = 0; i < 150; i++) {
        if (i === 125) forget(); // only the settled pose counts
        cat.settle(TUNING.step, action.stand, action.heading);
        physics.step();
        busy.time += TUNING.step;
        frame();
      }
      const [part, depth] = [...worst].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
      if (depth > 0.03) bad.push(`${action.kind} at ${entity.id}: ${part} ${(depth * 100).toFixed(1)} cm`);
      life.stop();
      busy.action = null;
    }
  }
  return bad;
}

describe('the cat stays out of things while it', () => {
  it.each([0, 1, 2])('sleeps (%d)', async (part) => expect(await tryAll(['sleepable'], part, 3)).toEqual([]), 30_000);
  it('eats, drinks, scratches and uses the toilet', async () => expect(await tryAll(['edible', 'drinkable', 'scratchable', 'toilet'])).toEqual([]), 30_000);
  it('is stroked', async () => expect(await tryAll(['friendly'])).toEqual([]), 30_000);
});
