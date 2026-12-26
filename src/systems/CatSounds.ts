import type { EventBus } from '../engine/EventBus';
import type { Sound } from '../engine/Sound';
import { DIGGING, type CatLife, type LifeEvents } from './CatLife';

/** Turns what the cat does into sounds. */
export class CatSounds {
  private wait = 0;

  constructor(private readonly sound: Sound, events: EventBus<LifeEvents>) {
    events.on('cat:meow', ({ sad }) => sound.meow(sad));
    events.on('cat:hurt', () => sound.meow(true));
    events.on('cat:swat', ({ hit }) => sound.burst(hit ? 500 : 1500, hit ? 0.09 : 0.12, hit ? 0.35 : 0.06));
    events.on('item:broken', () => sound.crash());
    events.on('item:picked', () => sound.burst(700, 0.06, 0.12));
    events.on('item:used', () => sound.burst(1400, 0.12, 0.25));
  }

  update(life: CatLife, dt: number): void {
    const kind = life.action && life.action.time > 0.5 ? life.action.kind : null;
    this.sound.purr(kind === 'sleep' || kind === 'pet');
    this.wait -= dt;
    if (!kind || this.wait > 0) return;
    if (kind === 'eat') this.play(0.29, 1900, 0.09, 0.22);
    else if (kind === 'drink') this.play(0.27, 900, 0.07, 0.16, 3);
    else if (kind === 'scratch') this.play(0.35, 2600, 0.24, 0.16);
    else if (kind === 'groom') this.play(0.9, 1100, 0.22, 0.05);
    else if (kind === 'toilet' && life.action!.time > DIGGING) this.play(0.33, 1500, 0.22, 0.14);
  }

  private play(every: number, frequency: number, length: number, volume: number, q = 1): void {
    this.wait = every;
    this.sound.burst(frequency, length, volume, q);
  }
}
